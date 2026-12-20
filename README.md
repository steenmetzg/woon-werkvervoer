# WoonWerk

Leg per werkdag met één tik vast hoe je naar je werk bent gegaan: thuis, trein, fiets, auto of vrij.
De specificatie staat in [SPEC.md](SPEC.md).

De app staat online op https://steenmetzg.github.io/woon-werkvervoer/

<img src="docs/screenshot-telefoon.png" alt="De app op een telefoon" width="300">

## Starten op je computer

Je hebt [Node.js](https://nodejs.org) nodig (versie 20 of nieuwer). Open een terminal in deze map en typ:

```
npm install
npm run dev
```

Open daarna het adres dat verschijnt (meestal http://localhost:5173).

## Handige opdrachten

| Opdracht | Wat het doet |
|----------|--------------|
| `npm run dev` | Start de app om te bekijken en aan te werken. |
| `npm test` | Draait de automatische tests van alle acceptatiecriteria. |
| `npm run build` | Maakt de versie om online te zetten, in de map `dist`. |

## Op je telefoon

De app is een progressive web app. Open https://steenmetzg.github.io/woon-werkvervoer/ in Chrome en kies in het menu
(drie puntjes) **App installeren**, of tik op **Installeren** in de balk onderaan die de app zelf toont zolang hij nog niet geïnstalleerd is. De app staat daarna tussen je andere apps en werkt ook zonder internet.

Elke wijziging op de branch `main` wordt automatisch getest en online gezet via GitHub Pages. De app haalt een nieuwe
versie op de achtergrond op; die is actief de volgende keer dat je de app opent.

Je keuzes worden alleen op die telefoon bewaard. Maak daarom af en toe een backup via het tandwiel rechtsboven.

## Opbouw

- `src/App.tsx`: het scherm met de week, de knoppen en het swipen tussen weken
- `src/Settings.tsx`: het scherm Instellingen en backup
- `src/Overview.tsx`: de overzichten thuiswerkvergoeding, kilometervergoeding en vrije dagen
- `src/BadgeIcon.tsx`: het icoon met euroteken of vinkje op de knoppen naar de overzichten
- `src/backup.ts`: het backupbestand maken en controleren, en wat pwa-basis voor de backup nodig heeft
- `src/storageKey.ts`: de opslagnamen van pwa-basis (`woonwerk-…`) en het eenmalig overzetten van de oude namen
- `src/dates.ts`: rekenen met datums (maandag van de week, Nederlandse namen)
- `src/storage.ts`: bewaren en ophalen van keuzes in de browser
- `src/index.css`: de eigen vormgeving (de basisstijl komt uit pwa-basis)
- **pwa-basis** (`github:steenmetzg/pwa-basis`, een vaste versie in `package.json`): de gedeelde code van Lijstjes, WoonWerk en Timer: bevestigingsvraag, installatievraag, melding nieuwe versie, spraak, backup en automatische backup, tellen met GoatCounter en de basisstijl
- `src/*.test.tsx`: de tests, één groep per acceptatiecriterium
- `public/`: app-icoon en manifest voor het installeren
- `vite.config.ts`: bouwinstellingen, inclusief de service worker voor offline gebruik
