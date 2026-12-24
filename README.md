# Even Keys

**Split the rent so nobody wants to swap.** Try it: https://even-keys.amplify.app

![The answer for a four-person house: each room on a floor plan with its rent and the person who gets it](docs/even-keys.jpg)

The rooms in a shared house aren't equal, so an equal split isn't fair. In Even Keys everyone privately says what each room is worth to them. The app then hands out the rooms and sets each rent so that nobody would trade places with anyone else.

- No accounts, ads or tracking. You share one link, or pass one phone around.
- Nobody ever sees anyone else's numbers, including the person who set the house up.
- Everyone gets a private table showing why their own room is their best deal.

Built on [AWS Amplify Gen 3](https://docs.aws.amazon.com/amplify/latest/userguide/). Launched with the [Agent Toolkit for AWS](docs/agent-toolkit.md) for the Amplify Your Ideas competition. MIT licensed.

## Try it on your computer

You need Node 24 or newer. You don't need an AWS account.

```sh
npm install
npm run dev          # the sample house and "pass this phone around"
npm run dev:shared   # shared links too, on a stand-in for the AWS backend
npm test             # 19 tests, including the real migration in real Postgres
npm run build
```

`dev:shared` runs the same migration file in PGlite (Postgres compiled to WebAssembly) and answers the Data API's function calls as the public role. Its data disappears when you stop it.

## Put it on AWS

You need the AWS CLI v2 and an AWS account.

```sh
aws login
aws amplifygen3 deploy                    # a preview to check
aws amplifygen3 deploy --env production   # the public one
```

`amplify.jsonc` describes the site and its database. Each deployment applies new files from `migrations/`.

On the free plan the database pauses after 7 days without use, and visitors don't wake it. The site is static, so it stays up, and so do the sample house and "pass this phone around". To bring shared links back:

```sh
aws amplifygen3 backend resume --app even-keys
```

## How it works

```
browser (React, static)                      Amplify Gen 3 backend
┌──────────────────────────┐   six RPCs   ┌────────────────────────────────┐
│ floor plan, bid sheet    │ ───────────► │ Postgres                       │
│ a secret this browser    │              │  tables: no public access      │
│ made for itself          │ ◄─────────── │  six functions: the only door  │
└──────────────────────────┘ rooms, rents │  fair_split(): the solver      │
                             + your own   └────────────────────────────────┘
                               numbers
```

### The database is the referee

The numbers people seal are the sensitive part, so they never leave the database. The solver is a SQL function that runs in the same transaction as the last person's seal.

- Row level security is on for every table, with no policies and no grants. The public key can't read a single row directly.
- Six `security definer` functions are the only way in: `create_house`, `get_house`, `claim_seat`, `seal_bids`, `release_seat` and `delete_house`.
- Nobody signs in. Each browser makes a 256-bit secret, and the database keeps only its SHA-256 hash.
- House codes sit after the `#` in the address, so they never reach the web server's logs.
- Houses are deleted after 60 days, or right away by whoever set them up.

### The maths

Everyone's numbers add up to the rent. We want an *envy-free* answer: at these prices, nobody would rather have another room. There are usually many, so we take the one that leaves the least happy person as happy as possible (*maximin*).

That is normally solved as a linear program. Here it reduces to something small enough for a SQL function:

1. Give out the rooms so their total worth is as high as possible.
2. For each pair of people, work out how much more one values the other's room than its owner does.
3. Find the longest chain of those gaps from each person, using one Floyd–Warshall pass. That is exactly how far ahead of the worst-off person each one has to be. The rents follow.

The same algorithm is in [`src/lib/fair.ts`](src/lib/fair.ts) for passing one phone around, and in [`migrations/`](migrations/) for shared houses. The tests check that:

- the answer is envy-free and adds up to the cent on 3,000 random houses
- it matches a brute-force search for the maximin answer
- both versions agree to the cent on 250 random houses

Background: Gal, Mash, Procaccia and Zick, *Which Is the Fairest (Rent Division) of Them All?*, 2016.

## Limits worth knowing

- Two to six people, with one room each.
- "Fair" means fair by the numbers people sealed. Someone who misstates what a room is worth to them can end up with a room they like less.
- The answer itself gives away a little. In a two-person house, for example, your rent hints at what the other person sealed.
- A room nobody wants can get a rent below zero, meaning the others pay someone to take it. The app says so plainly.
- Anyone with the link can pick a free name. The person who set the house up can free a place again.
- `npm audit` reports a flaw in phone-number sign-in in `better-auth`, which Amazon's client library depends on. As of 24 December 2026 there is no fix. Even Keys has no sign-in and never calls that code.

## Layout

| Path | What's there |
| --- | --- |
| `migrations/` | Tables, access rules, the six functions and the solver |
| `src/lib/` | The solver, the bid sliders' arithmetic and the floor plan layout |
| `src/data/` | One interface, two ways to keep a house: this device or Amplify |
| `src/pages/`, `src/components/` | The screens |
| `scripts/local-backend.mjs` | The stand-in backend for local work |
| `tests/` | The solver, the sliders and the database |

Fonts: Familjen Grotesk and Atkinson Hyperlegible Next, both under the SIL Open Font License.
