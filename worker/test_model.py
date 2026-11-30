import numpy as np
import pytest
from scipy.optimize import check_grad
from scipy.stats import spearmanr

import model as M


def simulate(n=60, votes=6000, seed=0, prior_noise=1.5):
    rng = np.random.default_rng(seed)
    true = rng.normal(0, 3, n)
    d = M.Data(n=n, prior_mu=true + rng.normal(0, prior_noise, n), prior_sigma=np.full(n, 2.0))
    for _ in range(votes):
        i, j = rng.choice(n, 2, replace=False)
        p = 1 / (1 + np.exp(-(true[i] - true[j])))
        d.add_pair(i, j, 1.0 if rng.random() < p else 0.0)
    return true, d


def test_no_votes_returns_prior():
    d = M.Data(n=3, prior_mu=np.array([1.0, 0.0, -1.0]), prior_sigma=np.ones(3))
    f = M.fit(d)
    assert np.allclose(f.theta, d.prior_mu, atol=1e-6)
    assert np.allclose(f.sigma, 1.0)


def test_votes_recover_true_order_better_than_prior():
    true, d = simulate()
    f = M.fit(d)
    assert spearmanr(true, f.theta).statistic > 0.95
    assert spearmanr(true, f.theta).statistic > spearmanr(true, d.prior_mu).statistic
    assert np.all(f.sigma < 2.0)  # data shrank the uncertainty


def test_gradient_matches_numeric():
    # includes ties, bias terms and a Plackett-Luce ranking
    rng = np.random.default_rng(1)
    d = M.Data(n=6, prior_mu=np.zeros(6), prior_sigma=np.full(6, 2.0), group=np.array([0, 0, 1, 1, 2, 2]))
    for _ in range(40):
        i, j = rng.choice(6, 2, replace=False)
        d.add_pair(i, j, rng.choice([0.0, 0.5, 1.0]), w=rng.random(), voter=0)
    d.add_ranking([5, 3, 1, 0, 2, 4], w=0.7)
    # rebuild the objective via a tiny wrapper around fit internals
    import scipy.optimize as so
    captured = {}
    real = so.minimize

    def spy(fun, x0, **kw):
        captured['fun'] = fun; captured['x0'] = x0
        return real(fun, x0, **kw)
    M.minimize = spy
    try:
        M.fit(d)
    finally:
        M.minimize = real
    fun, x0 = captured['fun'], captured['x0'] + rng.normal(0, 0.5, len(captured['x0']))
    err = check_grad(lambda x: fun(x)[0], lambda x: fun(x)[1], x0)
    assert err < 1e-4


def test_ties_pull_ratings_together():
    d = M.Data(n=2, prior_mu=np.array([2.0, -2.0]), prior_sigma=np.ones(2))
    for _ in range(50):
        d.add_pair(0, 1, 0.5)
    f = M.fit(d)
    assert abs(f.theta[0] - f.theta[1]) < 1.0


def test_ranking_counts_like_capped_votes():
    n = 30
    d1 = M.Data(n=n, prior_mu=np.zeros(n), prior_sigma=np.ones(n))
    d1.add_ranking(list(range(n)))
    f = M.fit(d1)
    assert spearmanr(np.arange(n), -f.theta).statistic > 0.99
    # one 30-item list must not move the top item more than ~10 direct wins would
    d2 = M.Data(n=n, prior_mu=np.zeros(n), prior_sigma=np.ones(n))
    for j in range(1, 11):
        d2.add_pair(0, j, 1.0)
    assert f.theta[0] <= M.fit(d2).theta[0] + 0.5


def test_tier_list_converts_to_pairs():
    d = M.Data(n=4, prior_mu=np.zeros(4), prior_sigma=np.ones(4))
    d.add_tier_list({0: 0, 1: 0, 2: 3, 3: 5})
    f = M.fit(d)
    assert f.theta[0] > f.theta[2] > f.theta[3]
    assert abs(f.theta[0] - f.theta[1]) < 0.05
    assert sum(d.w) <= M.TIER_LIST_VOTE_CAP + 1e-9


def test_franchise_bias_is_absorbed():
    # Two equal characters from different franchises. Fan voters always pick franchise 0.
    rng = np.random.default_rng(3)
    n = 2
    d = M.Data(n=n, prior_mu=np.zeros(n), prior_sigma=np.full(n, 3.0), group=np.array([0, 1]))
    for fan in range(20):
        for _ in range(10):
            d.add_pair(0, 1, 1.0, voter=fan)
    for neutral in range(20, 60):
        d.add_pair(0, 1, 1.0 if rng.random() < 0.5 else 0.0, voter=neutral)
    with_bias = M.fit(d)
    d.group = None
    without = M.fit(d)
    gap_with = with_bias.theta[0] - with_bias.theta[1]
    gap_without = without.theta[0] - without.theta[1]
    assert gap_with < gap_without * 0.75  # reduced, not eliminated: fans can't be told apart from truth without neutral votes


def test_low_weight_brigade_barely_moves_rating():
    d = M.Data(n=2, prior_mu=np.array([2.0, -2.0]), prior_sigma=np.full(2, 0.5))
    for _ in range(500):
        d.add_pair(1, 0, 1.0, w=0.01)   # quarantined-grade weight
    f = M.fit(d)
    assert f.theta[0] > f.theta[1]


@pytest.mark.parametrize('pi,label', [(5, 'Human'), (55, 'Planet'), (88, 'Universe'), (99, 'Outerversal')])
def test_tiers(pi, label):
    assert M.tier_of(pi) == label


def test_tier_label_shows_span():
    assert M.tier_label(70, 8) == 'Star–Galaxy'
    assert M.tier_label(55, 4) == 'Planet'
