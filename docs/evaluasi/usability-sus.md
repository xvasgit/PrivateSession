# Usability Procedure: System Usability Scale

- **Written on:** 2027-01-02, before the first respondent.
- **Form for respondents:** [`formulir-sus.md`](formulir-sus.md) (Indonesian).
- **Targets (`Q-03`):** mean SUS score ≥ 68, and at least 80% of the scenario tasks completed without help.

## Instrument

The questionnaire is the Indonesian adaptation of the SUS by Sharfina and Santoso (2016), derived from Brooke (1996): 10 statements, answered from 1 (strongly disagree) to 5 (strongly agree).

The original paper is behind a paywall and could not be opened while this plan was written. The wording in the form comes from two later publications that quote the adaptation with identical sentences (see Sources). Only one misplaced bracket in statement 6 was corrected. Every respondent gets the same wording.

## Respondents

- **Target users:** students or professionals who take part in meetings or group discussions, aged 18 or older, and who have not used PrivateSession before.
- **Number:** at least 5 target users.
- **Peers:** classmates from the same courses may take part. They are marked as peers and reported separately.
- The developer does not answer the questionnaire.

## Steps

1. The administrator creates one synthetic account per respondent (`responden01@contoh.test`, and so on) with a random initial password. Passwords are never committed.
2. The respondent reads the explanation and agrees to take part.
3. The respondent completes the 7 tasks on <https://privatesession-three.vercel.app/>, using their own device.
4. The observer does not explain the product or point at the screen. Help is allowed only for problems outside the product, such as the network or a mistyped account. Any other help marks the task as **not completed without help**.
5. Right after the last task, the respondent answers the 10 statements, before any discussion.
6. The accounts are deactivated after the evaluation.

All respondents use the same product version. If the interface changes during the evaluation, respondents before and after the change are reported separately.

## Data

Answers go to `docs/evaluasi/data/sus-respons.csv`, one row per respondent:

`id,group,device,q1,q2,q3,q4,q5,q6,q7,q8,q9,q10,tasks_completed,tasks_total,note`

- `id` is `R01`, `R02`, and so on. `group` is `target` or `peer`.
- No name, email, student number or IP address is stored. Notes that could identify somebody are reworded.
- An incomplete questionnaire is reported as incomplete and left out of the mean. Missing answers are not filled in.

## Calculation

- Odd statements (1, 3, 5, 7, 9): answer − 1.
- Even statements (2, 4, 6, 8, 10): 5 − answer.
- Score = sum of the 10 values × 2.5. The result is between 0 and 100 and is **not** a percentage.

Worked example with invented answers `4, 2, 4, 1, 4, 2, 5, 2, 4, 3`: odd values 3 + 3 + 3 + 4 + 3 = 16, even values 3 + 4 + 3 + 3 + 2 = 15, score (16 + 15) × 2.5 = **77.5**.

## Interpretation

- Report _n_, the mean, the range and every individual score, for target users and peers separately.
- Describe the mean with the adjective scale of Bangor, Kortum and Miller (2009), Table 3, and cite the values from the paper.
- 68 is used as the target because it is commonly cited as the average SUS score.
- With about 5 respondents, one person changes the mean noticeably. The result describes this group and does not represent all users.

## Sources

- Sharfina, Z., & Santoso, H. B. (2016). An Indonesian adaptation of the System Usability Scale (SUS). _ICACSIS 2016_, 145–148. <https://doi.org/10.1109/ICACSIS.2016.7872776>
- Wording quoted in: <https://www.edisusilo.com/cara-menggunakan-system-usability-scale/> and <https://repository.wicida.ac.id/4656/2/1641076-S1-JURNAL.pdf> (both opened on 2027-01-02).
- Bangor, A., Kortum, P., & Miller, J. (2009). Determining what individual SUS scores mean: Adding an adjective rating scale. _Journal of Usability Studies, 4_(3), 114–123.
- Brooke, J. (1996). SUS: A "quick and dirty" usability scale. In _Usability Evaluation in Industry_ (pp. 189–194). Taylor & Francis.
