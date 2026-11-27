# Vad fattas i raden?

Kotten lägger en rad med saker på hyllan i ett mönster — äpple, svamp, äpple, svamp …
En filt läggs över raden, en sak i **mitten** av raden försvinner, och när filten dras
undan får barnet lägga tillbaka rätt sak från brickan med tre kort.

- Live: https://vadfattas.shipholm.dev
- Ålder: 4–7 år. Ingen läsning krävs — rösten frågar, bilderna svarar.
- Sex rader per lek: AB (2 varianter), AAB, AB (längre rad), ABC (2 varianter). Sedan fest.
- Ingen förlust, inga minuspoäng. Fel svar ger ett vänligt nej, och efter två försök lyser
  rätt kort.

## Vad det tränar

Upprepade mönster (AB, AAB, ABC) är grunden för senare algebraiskt tänkande: att hitta
enheten som upprepas och använda den för att förutsäga vad som ska stå på en plats.
Gapet ligger medvetet i mitten av raden (svårare än i slutet, eftersom barnet måste läsa
både det som kommer före och efter) och raden döljs en kort stund, så arbetsminnet får
bära mönstret också. De två första ronderna visar en liten klammer under mönstrets enhet.

## AI i appen

Innehållet (meningarna Kotten säger, mönstren och upplägget) är skrivet av en AI när
spelet byggdes och ligger färdigt som data i appen. **Inget skickas till AI när barnet
spelar**, inget barns data lämnar enheten och barnet kan inte få ett oväntat svar.
Rösterna är förinspelade filer som ligger i appen.

## Teknik

En sida, ingen server, inga beroenden. `index.html` + `app.js` (canvas), `kotten.js`
(figuren), `ljud/` (förinspelad svensk röst), `sw.js` (offline) och
`manifest.webmanifest` (hemskärm). Allt ritas i canvas — inga emoji, inga externa bilder.

Testkrok: `window.__vr` med `state()`, `start()`, `snabb()`, `tillGissar()`,
`tillTom(i)`, `fest()` och `errs()`.