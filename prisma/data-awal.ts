/** Module 9: synthetic, public agenda templates shared by every visitor. */
export const seedAgendaTemplates = [
  {
    title: "Weekly team standup",
    category: "standup",
    description: "Short synthetic check-in on progress and blockers.",
    agendaItems: ["Progress since last week", "Blockers", "Next steps"],
    durationMinutes: 15,
  },
  {
    title: "Project kickoff",
    category: "kickoff",
    description: "Synthetic agenda for aligning goals before work starts.",
    agendaItems: ["Goals and scope", "Roles", "Timeline", "Risks"],
    durationMinutes: 60,
  },
  {
    title: "Thesis consultation",
    category: "consultation",
    description: "Synthetic supervisor consultation outline.",
    agendaItems: ["Progress summary", "Supervisor feedback", "Revisions due"],
    durationMinutes: 30,
  },
  {
    title: "Sprint retrospective",
    category: "retrospective",
    description: "Synthetic review of what worked and what to change.",
    agendaItems: ["What went well", "What to improve", "Action items"],
    durationMinutes: 45,
  },
] as const;

export const seedMeetings = [
  {
    sessionCode: "LAB-M06-LECTURE",
    title: "Synthetic database lecture",
    segments: [
      {
        sequence: 1,
        content: "Synthetic opening: discuss database relationships.",
      },
      {
        sequence: 2,
        content: "Synthetic follow-up: verify transaction rollback. Catatan 🔐",
      },
    ],
  },
  {
    sessionCode: "LAB-M06-REVIEW",
    title: "Synthetic prototype review",
    segments: [
      {
        sequence: 1,
        content: "Synthetic review: no real meeting was recorded.",
      },
    ],
  },
] as const;
