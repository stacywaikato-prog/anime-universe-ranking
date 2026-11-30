"""Bayesian Bradley-Terry rating model for the Anime Power Index.

Strengths live on a logit scale (theta). The public Power Index is PI = 50 + 5 * theta,
so one "class" (about 10 PI) is a 2-logit gap: the stronger side wins ~88% of votes.

Model, per dimension:
  theta_i ~ Normal(prior_mu_i, prior_sigma_i^2)          evidence prior
  beta_{u,f} ~ Normal(0, BIAS_SIGMA^2)                    voter u's bias toward franchise f
  d = theta_a - theta_b + beta_{u,f(a)} - beta_{u,f(b)}
  P(a wins), P(b wins), P(tie)  follow Davidson's tie extension of Bradley-Terry
  personal rankings: Plackett-Luce over the ordered list
Every observation carries a weight (trust x reputation x vote confidence).
The fit is a MAP estimate (L-BFGS); uncertainty is a diagonal Laplace approximation.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
from scipy.optimize import minimize
from scipy.special import expit

PI_PER_THETA = 5.0
TIE_NU = 0.5          # Davidson tie parameter
BIAS_SIGMA = 1.0      # prior sd of a voter's franchise bias, in logits
BIAS_MIN_VOTES = 5    # only model bias for (voter, franchise) pairs with this many votes
RANKING_VOTE_CAP = 10.0   # a full personal ranking counts like at most ~10 votes
TIER_LIST_VOTE_CAP = 5.0  # a tier list counts like at most ~5 votes


def pi_to_theta(pi):
    return (np.asarray(pi, dtype=float) - 50.0) / PI_PER_THETA


def theta_to_pi(theta):
    return np.clip(50.0 + PI_PER_THETA * np.asarray(theta, dtype=float), 0.0, 100.0)


@dataclass
class Data:
    n: int
    prior_mu: np.ndarray            # theta units
    prior_sigma: np.ndarray         # theta units
    group: np.ndarray | None = None # franchise index per item (for bias terms)
    # pairwise: arrays of a, b, outcome (1 = a, 0 = b, 0.5 = tie), weight, voter index
    a: list[int] = field(default_factory=list)
    b: list[int] = field(default_factory=list)
    y: list[float] = field(default_factory=list)
    w: list[float] = field(default_factory=list)
    voter: list[int] = field(default_factory=list)
    rankings: list[tuple[np.ndarray, float]] = field(default_factory=list)

    def add_pair(self, a: int, b: int, y: float, w: float = 1.0, voter: int = -1):
        self.a.append(a); self.b.append(b); self.y.append(y); self.w.append(w); self.voter.append(voter)

    def add_ranking(self, order, w: float = 1.0):
        order = np.asarray(order, dtype=int)
        if len(order) >= 2:
            self.rankings.append((order, w * min(1.0, RANKING_VOTE_CAP / (len(order) - 1))))

    def add_tier_list(self, tiers: dict[int, int], w: float = 1.0, voter: int = -1):
        """tiers: item -> tier index (0 = best). Higher tier beats lower; same tier = weak tie."""
        items = list(tiers.items())
        pairs = []
        for x in range(len(items)):
            for z in range(x + 1, len(items)):
                (i, ti), (j, tj) = items[x], items[z]
                pairs.append((i, j, 0.5 if ti == tj else (1.0 if ti < tj else 0.0)))
        if not pairs:
            return
        each = w * min(1.0, TIER_LIST_VOTE_CAP / len(pairs))
        for i, j, y in pairs:
            self.add_pair(i, j, y, each * (0.5 if y == 0.5 else 1.0), voter)


@dataclass
class Fit:
    theta: np.ndarray
    sigma: np.ndarray
    n_obs: np.ndarray       # weighted-free count of observations touching each item
    converged: bool

    @property
    def pi(self):
        return theta_to_pi(self.theta)

    @property
    def pi_sigma(self):
        return PI_PER_THETA * self.sigma


def _lse3(x0, x1, x2):
    m = np.maximum(np.maximum(x0, x1), x2)
    e0, e1, e2 = np.exp(x0 - m), np.exp(x1 - m), np.exp(x2 - m)
    s = e0 + e1 + e2
    return m + np.log(s), e0 / s, e1 / s, e2 / s


def _pair_loglik(d, y):
    """Davidson log-likelihood and its derivative w.r.t. d, vectorised."""
    lnnu = np.log(TIE_NU)
    ll = np.empty_like(d); g = np.empty_like(d)
    win, lose, tie = y == 1.0, y == 0.0, y == 0.5
    if win.any():
        dd = d[win]
        z, _, p1, p2 = _lse3(np.zeros_like(dd), -dd, lnnu - dd / 2)
        ll[win] = -z; g[win] = p1 + 0.5 * p2
    if lose.any():
        dd = d[lose]
        z, _, p1, p2 = _lse3(np.zeros_like(dd), dd, lnnu + dd / 2)
        ll[lose] = -z; g[lose] = -(p1 + 0.5 * p2)
    if tie.any():
        dd = d[tie]
        z, p0, p1, _ = _lse3(dd / 2, -dd / 2, np.full_like(dd, lnnu))
        ll[tie] = lnnu - z; g[tie] = -(0.5 * p0 - 0.5 * p1)
    return ll, g


def fit(data: Data, max_iter: int = 500) -> Fit:
    n = data.n
    a = np.asarray(data.a, dtype=int); b = np.asarray(data.b, dtype=int)
    y = np.asarray(data.y, dtype=float); w = np.asarray(data.w, dtype=float)
    voter = np.asarray(data.voter, dtype=int)

    # Bias parameters for (voter, franchise) combos with enough votes.
    bias_index: dict[tuple[int, int], int] = {}
    ba = np.full(len(a), -1); bb = np.full(len(a), -1)
    if data.group is not None and len(a):
        ga, gb = data.group[a], data.group[b]
        counts: dict[tuple[int, int], int] = {}
        for v, f1, f2 in zip(voter, ga, gb):
            if v < 0 or f1 == f2:
                continue
            counts[(v, f1)] = counts.get((v, f1), 0) + 1
            counts[(v, f2)] = counts.get((v, f2), 0) + 1
        for key, c in counts.items():
            if c >= BIAS_MIN_VOTES:
                bias_index[key] = n + len(bias_index)
        for k, (v, f1, f2) in enumerate(zip(voter, ga, gb)):
            if v >= 0 and f1 != f2:
                ba[k] = bias_index.get((v, f1), -1); bb[k] = bias_index.get((v, f2), -1)
    m = n + len(bias_index)
    mu0 = np.concatenate([data.prior_mu, np.zeros(len(bias_index))])
    prec0 = np.concatenate([1.0 / data.prior_sigma ** 2, np.full(len(bias_index), 1.0 / BIAS_SIGMA ** 2)])

    def objective(x):
        diff = x - mu0
        f = 0.5 * np.sum(prec0 * diff * diff)
        g = prec0 * diff
        if len(a):
            d = x[a] - x[b]
            has_a, has_b = ba >= 0, bb >= 0
            d = d + np.where(has_a, x[np.maximum(ba, 0)], 0.0) - np.where(has_b, x[np.maximum(bb, 0)], 0.0)
            ll, gd = _pair_loglik(d, y)
            f -= np.sum(w * ll)
            gw = w * gd
            np.add.at(g, a, -gw); np.add.at(g, b, gw)
            np.add.at(g, ba[has_a], -gw[has_a]); np.add.at(g, bb[has_b], gw[has_b])
        for order, wr in data.rankings:
            t = x[order]
            suffix = np.logaddexp.accumulate(t[::-1])[::-1]        # S_k = LSE(t_k..t_n)
            f -= wr * np.sum(t - suffix)
            cum = np.logaddexp.accumulate(-suffix)                  # log sum_{k<=m} exp(-S_k)
            np.add.at(g, order, -wr * (1.0 - np.exp(t + cum)))
        return f, g

    res = minimize(objective, mu0.copy(), jac=True, method='L-BFGS-B', options={'maxiter': max_iter})
    x = res.x

    # Diagonal Laplace approximation: prior precision + Fisher information of the data.
    info = prec0[:n].copy()
    n_obs = np.zeros(n)
    if len(a):
        p = expit(x[a] - x[b])
        fi = w * p * (1 - p)
        np.add.at(info, a, fi); np.add.at(info, b, fi)
        np.add.at(n_obs, a, 1); np.add.at(n_obs, b, 1)
    for order, wr in data.rankings:
        t = x[order]
        p = expit(t[:-1] - t[1:])
        fi = wr * p * (1 - p)
        np.add.at(info, order[:-1], fi); np.add.at(info, order[1:], fi)
        np.add.at(n_obs, order, 1)
    return Fit(theta=x[:n], sigma=1.0 / np.sqrt(info), n_obs=n_obs, converged=bool(res.success))


# ───────────── Presentation helpers ─────────────
CLASSES = [
    (0, 'Human'), (10, 'Street'), (20, 'Building'), (30, 'City'), (40, 'Continent'), (50, 'Planet'),
    (60, 'Star'), (70, 'Galaxy'), (80, 'Universe'), (90, 'Multiverse'), (97, 'Outerversal'),
]
Z80 = 1.2816


def tier_of(pi: float) -> str:
    name = CLASSES[0][1]
    for lo, label in CLASSES:
        if pi >= lo:
            name = label
    return name


def tier_label(mu: float, sigma: float) -> str:
    """Class of the score; two classes when the central 50% range crosses a boundary."""
    a, b = tier_of(max(0.0, mu - 0.674 * sigma)), tier_of(min(100.0, mu + 0.674 * sigma))
    return tier_of(mu) if a == b else f'{a}–{b}'


def interval(mu_pi: float, sigma_pi: float) -> tuple[float, float]:
    return max(0.0, mu_pi - Z80 * sigma_pi), min(100.0, mu_pi + Z80 * sigma_pi)


def dispute_label(split: float, lore_gap: float | None, sigma_pi: float, challenges: int = 0) -> str:
    score = (0.4 * split
             + 0.4 * (min(1.0, abs(lore_gap) / 20) if lore_gap is not None else 0.0)
             + 0.5 * min(1.0, max(0.0, (sigma_pi - 5) / 10))
             + 0.2 * min(1.0, challenges / 3))
    return 'Low' if score < 0.25 else 'Medium' if score < 0.5 else 'High'


def lore_rating(evidence_sigma_pi: float, approved_feats: int) -> float:
    return float(np.clip(100 - 6 * evidence_sigma_pi + 4 * min(5, approved_feats), 0, 100))
