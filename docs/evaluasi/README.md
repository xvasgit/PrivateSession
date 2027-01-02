# Evaluation Plan for `v1.0`

- **Written on:** 2027-01-02, before any `v1.0` measurement.
- **Measured against:** the criteria in [`docs/kebutuhan.md`](../kebutuhan.md) (`K-01` to `K-18`, `Q-01` to `Q-06`).
- This file is the plan. Each result gets its own file, which is added only when the measurement exists.

## Which version is measured

1. **Before improvements:** a baseline on `main` at `f963d20`, used only to show the effect of later changes.
2. **Release candidate:** after the code freeze. From then on only documentation may change.
3. **Release:** tag `v1.0`. `git diff <candidate>..v1.0 -- app components lib prisma scripts proxy.ts next.config.ts package.json package-lock.json` must be empty. If it is not, the affected measurements are repeated.

Every result file names the commit, date, environment and command.

## Four dimensions

| Dimension         | Method                                                                                               | Tools                                                                      | Conditions                                                                                                                                                                                 | Data recorded                                                             | Known limits                                                                                                     | Result file          |
| ----------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------- |
| **Functionality** | Check every criterion of `K-01` to `K-18`                                                            | Vitest, Playwright, and a written manual check                             | Automated tests in CI on the release commit with PostgreSQL 18. Manual check on the production URL with synthetic accounts                                                                 | Pass or fail per criterion, with evidence; percentage of requirements met | Criteria that damage data or stop the database are tested in CI only, never on production                        | `fungsionalitas.md`  |
| **Usability**     | Target users complete scenario tasks without help, then fill in the System Usability Scale           | SUS, Indonesian version; [form](formulir-sus.md)                           | Same tasks, same wording and same product version for everybody; see [procedure](usability-sus.md)                                                                                         | Score per respondent, _n_, mean, range, task completion, observations     | Small convenience sample; the interface is in English                                                            | `usability-hasil.md` |
| **Performance**   | Lighthouse navigation audit, 5 runs per page, median reported. One scripted interaction for INP      | Lighthouse 13.9.1 (in `package.json`), Chrome                              | Production: `/`, `/sign-in/`, `/katalog/`. Local release build: `/meetings/` signed in with a fixed number of synthetic meetings. Default mobile emulation; no other heavy program running | Score, LCP, CLS, TBT, INP, transferred JavaScript, all runs               | Lab data from one laptop and one network, not field data from real users. The first request after idle is slower | `performa.md`        |
| **Security**      | Review the risks after integration, run the negative tests again, and carry out a limited assessment | Vitest, Playwright, `npm audit`, Gitleaks, and the tools in the plan below | Own VM and own laptop only, synthetic data, within [`security/roe.md`](../../security/roe.md); steps in [`security/assessment-plan.md`](../../security/assessment-plan.md)                 | Result per OWASP Top 10:2025 category; findings with status               | Not a full penetration test. Production is used normally but never attacked                                      | `keamanan.md`        |

## From finding to improvement

Findings from all four dimensions go into one list, `perbaikan.md`:

`ID | Found in | Finding | Effect on the user | Priority | Change (commit) | Retest result`

- Problems with a **Must** requirement, and security findings rated Critical or High, are handled first.
- After every change, the full automated suite runs again to show that earlier behaviour still works.
- Findings that stay open are listed with the reason. They are not removed from the list.

## Rules for honest data

- Only real measurements are reported. Failed runs and low scores stay in the result.
- Respondents are real people. Their names, emails and student numbers are never stored in this repository.
- Targets were fixed in `docs/kebutuhan.md` before measuring and are not lowered afterwards.
