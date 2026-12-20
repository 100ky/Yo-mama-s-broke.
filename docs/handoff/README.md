# Handoff soubory (spolupráce `100ky` & `theshamot`)

Aby nevznikaly merge konflikty, **nemáme jeden společný log**. Každý má svůj vlastní soubor:

- [100ky.md](100ky.md)
- [theshamot.md](theshamot.md)

## Pravidla

1. Na začátku každého úkolu (člověk i AI agent) **přečte oba soubory**.
2. **Edituj výhradně svůj vlastní soubor.** Do souboru druhého nikdy nezapisuj.
3. Udržuj zápis stručný a aktuální (přepisuj starý stav místo nekonečného logu).
4. Změny ve sdílených souborech (`src/sim/types.ts`, `src/store/gameStore.ts`, `src/session/SessionDriver.ts`, `package.json`, `src/App.tsx`) vždy výslovně zapiš do sekce _Změny v kontraktech_.

## Šablona

```md
# Handoff — <nick>

Aktualizováno: YYYY-MM-DD

## Aktivní větev a úkol

- Větev: `feat/...`
- Úkol: krátký popis

## Soubory, kterých se dotýkám

- `src/...`

## Změny v kontraktech / rozhraních

- žádné

## Hotovo nedávno

- ...

## Vzkaz pro druhého / blokery

- žádné
```
