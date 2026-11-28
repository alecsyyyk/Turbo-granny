# Turbo Granny

![Turbo Granny în toate activitățile](design/vitrina.png)

Turbo Granny din *Dandadan*, ca animăluț în pixel art care trăiește pe desktopul tău (Windows).
Se plimbă pe bara de activități, o ia la fugă TURBO, doarme, ascultă muzică, stă pe telefon,
mănâncă și îți aruncă mingea în mouse.

## Ce face

| Activitate | Ce vezi |
| --- | --- |
| Repaus | respiră, clipește, se uită chiorâș din când în când |
| Plimbare | merge pe bara de activități cu capul întors spre direcția de mers |
| TURBO | fuge peste tot ecranul cu linii de viteză și praf, frânează, gâfâie |
| Somn | adoarme după 1 minut în care nu folosești calculatorul; se trezește când revii |
| Muzică | se așază cu căști și dă din cap; o face singură când pornești muzică pe calculator |
| Telefon | stă jos pe telefonul ei roz, morocănoasă |
| Mâncare | mănâncă un sandvici cu tăiței, în 3 mușcături |
| Mingea | aruncă o minge aurie care urmărește cursorul până îl nimerește, apoi o aduce înapoi |
| Mouse | o poți trage cu mouse-ul (se enervează) și cade la loc; un click o enervează |

Click dreapta pe ea (sau pe iconița de lângă ceas) deschide meniul: mărimea, activitățile de mai sus,
„Se plimbă singură", „Ascultă cu mine muzica de pe calculator", „Pornește odată cu Windows".

Muzica de pe calculator e detectată prin Windows (Spotify, browser, orice player).
Aplicația citește doar dacă se redă ceva, nu și ce melodie e. Nimic nu iese din calculator.

## Pornire

Ai nevoie de Windows 10/11 și [Node.js](https://nodejs.org) 22 sau mai nou.

```bash
npm install
npm start           # pornește direct din folder
npm run package     # face dist/Turbo Granny-win32-x64/Turbo Granny.exe
npm run shortcut    # pune scurtături „Turbo Granny" pe Desktop și în meniul Start
```

După `npm run package`, scurtăturile pornesc `Turbo Granny.exe`, fără terminal.

## Cum e desenată

Personajul nu e desenat pixel cu pixel. E construit din forme (elipse, triunghiuri rotunjite, linii)
în [tools/draw-granny.js](tools/draw-granny.js), iar scriptul le transformă în pixeli la 80 × 80.
Fiecare cadru e o „poză" a acelorași forme: capul întors, picioarele ridicate, căști, telefon etc.

```bash
npm run sprites     # regenerează sprites/sprites.js, design/*.png și iconițele din assets/
```

Deschide [preview.html](preview.html) în browser ca să vezi toate cadrele și animația de repaus.

## Structura

```
src/main.js              fereastra transparentă, meniul, somnul, muzica, fizica mingii
src/renderer/renderer.js „creierul": stări, animații, mers, reacții la mouse
src/renderer/ball.js     fereastra mingii
src/media-watch.ps1      întreabă Windows dacă se redă muzică
sprites/sprites.js       cadrele (generat)
tools/draw-granny.js     desenul personajului
tools/package.mjs        face .exe-ul
```

## Teste rapide

Variabile de mediu utile când lucrezi la ea:

```powershell
$env:GRANNY_TEST = 'ball@2000,eat@12000'   # trimite comenzi la momentele date (ms)
$env:GRANNY_SLEEP_AFTER = '99999'          # nu adoarme în timpul testelor
npm start
```

## Notă

Proiect fan, non-comercial. Turbo Granny și *Dandadan* aparțin lui Yukinobu Tatsu și Shueisha.
