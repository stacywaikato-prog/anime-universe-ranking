import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Where to watch anime and read manga legally',
  description: 'Official places to watch anime and read manga and manhwa in English, including free options that pay the people who make them.',
};

// Official services only: run by, or licensed from, the publishers and studios. No scanlation or re-upload sites.
// Checked December 2026. Tapas is left out because it closes on 31 March 2027.
type Service = { name: string; url: string; note: string; cost: string };

const SECTIONS: { id: string; title: string; items: Service[] }[] = [
  {
    id: 'anime', title: 'Watch anime',
    items: [
      { name: 'Crunchyroll', url: 'https://www.crunchyroll.com/', cost: 'Subscription', note: 'The biggest anime library, with new episodes soon after Japan.' },
      { name: 'HIDIVE', url: 'https://www.hidive.com/', cost: 'Subscription', note: 'A smaller library with its own exclusives each season.' },
      { name: 'Netflix', url: 'https://www.netflix.com/', cost: 'Subscription', note: 'Anime originals and popular series alongside everything else.' },
      { name: 'Prime Video', url: 'https://www.primevideo.com/', cost: 'Subscription', note: 'A mix of anime series and films.' },
      { name: 'Disney+', url: 'https://www.disneyplus.com/', cost: 'Subscription', note: 'A small set of anime, some of it exclusive.' },
    ],
  },
  {
    id: 'manga', title: 'Read manga',
    items: [
      { name: 'MANGA Plus', url: 'https://mangaplus.shueisha.co.jp/updates', cost: 'Free and paid', note: 'From Shueisha, the publisher of Shonen Jump. New chapters the same day as Japan.' },
      { name: 'Shonen Jump', url: 'https://www.viz.com/shonenjump', cost: 'Free and paid', note: 'From VIZ. The latest chapters are free; a membership opens the back catalogue.' },
      { name: 'K MANGA', url: 'https://kmanga.kodansha.com/', cost: 'Free and paid', note: 'The official service from Kodansha.' },
      { name: 'BookWalker', url: 'https://bookwalker.com/', cost: 'Buy', note: 'Digital manga and light novels.' },
    ],
  },
  {
    id: 'manhwa', title: 'Read manhwa and webtoons',
    items: [
      { name: 'WEBTOON', url: 'https://www.webtoons.com/en/', cost: 'Free and paid', note: 'The largest official English webtoon library.' },
      { name: 'Tappytoon', url: 'https://www.tappytoon.com/en/comics/discover', cost: 'Free and paid', note: 'Official English releases of Korean comics and novels.' },
      { name: 'Manta', url: 'https://manta.net/en', cost: 'Subscription', note: 'Manhwa to binge on one monthly plan.' },
    ],
  },
];

export default function MediaPage() {
  return (
    <div className="space-y-10">
      <header className="space-y-4">
        <h1 className="text-5xl sm:text-6xl">Where to watch and read</h1>
        <p className="max-w-2xl text-muted">
          Official places to watch the anime and read the manga behind the rankings. They pay the people who make them, and several are free to start.
        </p>
      </header>

      {SECTIONS.map((s) => (
        <section key={s.id} aria-labelledby={s.id} className="space-y-3">
          <h2 id={s.id} className="text-3xl">{s.title}</h2>
          <ul className="card divide-y divide-rule">
            {s.items.map((x) => (
              <li key={x.name} className="flex items-start justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <a href={x.url} target="_blank" rel="noopener noreferrer" className="text-lg font-bold hover:text-accent hover:underline">
                    {x.name}<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                  <p className="text-sm text-muted">{x.note}</p>
                </div>
                <span className="chip shrink-0">{x.cost}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <p className="max-w-2xl text-sm text-muted">
        What&apos;s available, and the price, depends on your country. Some services carry titles for older readers, so check the age rating.
        We&apos;re not affiliated with any of these services and don&apos;t earn anything from these links.
      </p>
    </div>
  );
}
