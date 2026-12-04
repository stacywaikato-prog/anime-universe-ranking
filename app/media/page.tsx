import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Media Gallery',
  description: 'A curated collection of anime, manga, and manhwa streaming links from the Anime Power Index database.',
};

export default async function MediaPage() {
  return (
    <div className="space-y-8">
      <header className="space-y-4">
        <h1 className="text-5xl sm:text-6xl">Media Gallery</h1>
        <p className="text-muted">
          A collection of anime and manga streaming sites. Browse through curated links.
        </p>
      </header>

      <div className="card p-4 space-y-4">
        <h2 className="text-2xl font-display">Anime Streaming</h2>
        <ul className="divide-y divide-rule">
          {[
            { name: 'ReAniMe', url: 'https://reanime.cz/' },
            { name: 'AnimePahe', url: 'https://animepahe.pw/' },
            { name: 'AniKotoTV', url: 'https://anikototv.bz/' },
            { name: 'Enma', url: 'https://www.enma.lol' },
            { name: 'Miruro', url: 'https://www.miruro.to' },
            { name: 'Ani.pm', url: 'https://ani.pm/' },
            { name: 'AnimeX', url: 'https://animex.one/home' },
            { name: 'AniWaves', url: 'https://aniwaves.tv/' },
            { name: 'Fanim', url: 'https://fanime.tv/' },
          ].map((item) => (
            <li key={item.name} className="flex items-center gap-4 py-2">
              <a href={item.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-accent">
                {item.name}
              </a>
            </li>
          ))}
        </ul>

        <h2 className="text-2xl font-display">Manga/Manhwa Reading</h2>
        <ul className="divide-y divide-rule">
          {[
            { name: 'MangaBall', url: 'https://mangaball.net/' },
            { name: 'Atsu.moe', url: 'https://atsu.moe/' },
            { name: 'OniSAGA', url: 'https://onisaga.com/' },
            { name: 'Kagane', url: 'https://kagane.org/' },
            { name: 'AquaReader', url: 'https://aquareader.org/' },
          ].map((item) => (
            <li key={item.name} className="flex items-center gap-4 py-2">
              <a href={item.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-accent">
                {item.name}
              </a>
            </li>
          ))}
        </ul>

        <div className="pt-4">
          <p className="text-sm text-muted">
            <strong>Disclaimer:</strong> The links provided here are for informational purposes only. We take no responsibility and have no official affiliation with any of these third-party streaming or reading platforms.
          </p>
        </div>
      </div>
    </div>
  );
}