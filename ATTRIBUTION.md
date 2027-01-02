# Attribution

PrivateSession is released under the [MIT License](LICENSE). That license covers the code and documents in this repository. The packages and services below keep their own licenses.

## Runtime packages

| Package                                | Version | License      | Used for                          |
| -------------------------------------- | ------- | ------------ | --------------------------------- |
| `next`                                 | 16.5.3  | MIT          | Web framework                     |
| `react`, `react-dom`                   | 19.3.0  | MIT          | User interface                    |
| `better-auth`                          | 1.7.31  | MIT          | Accounts and sessions             |
| `@prisma/client`, `@prisma/adapter-pg` | 7.10.1  | Apache-2.0   | Database access                   |
| `pg`                                   | 8.23.1  | MIT          | PostgreSQL driver                 |
| `zod`                                  | 4.6.7   | MIT          | Input validation                  |
| `dotenv`                               | 18.0.9  | BSD-2-Clause | Local configuration               |
| `server-only`                          | 0.0.1   | MIT          | Keeps server code out of browsers |

Encryption, signatures and random values come from the Web Crypto API and `node:crypto` in Node.js. No cryptographic algorithm was written for this project.

## Development packages

| Package                                                        | Version                         | License    |
| -------------------------------------------------------------- | ------------------------------- | ---------- |
| `typescript`                                                   | 5.9.3                           | Apache-2.0 |
| `tailwindcss`, `@tailwindcss/postcss`, `postcss`               | 4.3.3, 4.3.3, 8.5.35            | MIT        |
| `eslint`, `eslint-config-next`, `prettier`                     | 9.39.5, 16.4.5, 3.9.10          | MIT        |
| `vitest`, `@vitest/coverage-v8`                                | 5.0.4                           | MIT        |
| `@playwright/test`, `lighthouse`                               | 1.64.0, 13.9.1                  | Apache-2.0 |
| `prisma`                                                       | 7.10.1                          | Apache-2.0 |
| `tsx`, `dotenv-cli`, `serve`                                   | 4.23.15, 11.1.0, 14.2.8         | MIT        |
| `@types/node`, `@types/pg`, `@types/react`, `@types/react-dom` | 24.19.2, 8.23.1, 19.3.0, 19.3.0 | MIT        |

Versions and licenses were read from the installed packages on 2027-01-02. `package-lock.json` lists every indirect package. Most of those use MIT, Apache-2.0, ISC or BSD licenses. Anyone who redistributes a built image should also check the indirect packages with other terms, for example `sharp`/`libvips` (LGPL-3.0-or-later), `lightningcss` (MPL-2.0), `elkjs` (EPL-2.0) and `caniuse-lite` data (CC-BY-4.0).

## Data and services

- **Weather data:** [Open-Meteo](https://open-meteo.com/), licensed under CC BY 4.0. The template page names the source next to the value.
- **Questionnaire:** System Usability Scale by Brooke (1996), Indonesian wording after Sharfina and Santoso (2016). Sources are listed in [`docs/evaluasi/usability-sus.md`](docs/evaluasi/usability-sus.md).
- **Images, fonts and recordings:** none from third parties. The interface uses fonts that are already installed on the device.
- **Meeting text, accounts and agenda templates:** synthetic, written for this project.

## AI assistance

Parts of the code, tests and documentation were written with Codex, Claude Code and Antigravity. [`AI_LOG.md`](AI_LOG.md) records what was used, what was corrected and how it was verified. The student reviews the result and is responsible for it.
