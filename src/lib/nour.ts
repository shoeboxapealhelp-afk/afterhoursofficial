export const NOUR_RESULTS = {
  nour_bravery: { name: "Nour Bravery", description: "You leaned toward responsible courage: speaking up, standing beside others and taking action when it matters." },
  nour_brilliance: { name: "Nour Brilliance", description: "You leaned toward thoughtful reasoning: checking evidence, exploring consequences and finding considered solutions." },
  nour_balance: { name: "Nour Balance", description: "You leaned toward empathy and fairness: listening carefully, making room for others and finding common ground." },
} as const;
export type NourResult = keyof typeof NOUR_RESULTS;
export function isNourResult(value: string): value is NourResult { return Object.hasOwn(NOUR_RESULTS, value); }
export function scoreNour(answers: number[]): NourResult {
  if (answers.length !== 10 || answers.some(a => !Number.isInteger(a) || a < 0 || a > 2)) throw new Error("Answer all 10 questions.");
  const counts = [0, 0, 0];
  for (const a of answers) counts[a] = (counts[a] ?? 0) + 1;
  const [bravery = 0, brilliance = 0, balance = 0] = counts;
  return bravery >= brilliance && bravery >= balance ? "nour_bravery" : brilliance >= balance ? "nour_brilliance" : "nour_balance";
}
export const NOUR_QUESTIONS = [
  { question: "A new member is being mocked in a group conversation. What would you do first?", answers: ["Speak up calmly and ask the group to stop.", "Review what happened and suggest a clear way to address it.", "Check in with the member and bring people into a kinder conversation."] },
  { question: "Your team gets credit for an idea that came from someone outside it. What matters most?", answers: ["Publicly give the original person credit, even if it feels awkward.", "Trace the contribution so the credit is accurate.", "Find a fair way to recognise everyone involved."] },
  { question: "A friend shares a dramatic claim about another person. How would you respond?", answers: ["Challenge spreading it before anyone gets hurt.", "Ask for reliable evidence before drawing a conclusion.", "Encourage a respectful conversation with the person affected."] },
  { question: "A community rule seems unfair to a small group of members. What's your approach?", answers: ["Raise the concern and advocate for a change.", "Compare the rule's purpose with its actual effects.", "Invite affected members and moderators to find a fair compromise."] },
  { question: "You realise your mistake has slowed down a shared project. What comes next?", answers: ["Own the mistake promptly and start putting it right.", "Work out the cause and a reliable repair plan.", "Ask what the team needs and agree on a manageable next step."] },
  { question: "Two friends disagree and both ask you to take their side. What would you prioritise?", answers: ["Say honestly where you stand while refusing personal attacks.", "Understand the facts before deciding what seems reasonable.", "Help each friend feel heard without choosing a team."] },
  { question: "A volunteer opportunity matters to you, but your schedule is full. How do you decide?", answers: ["Choose one concrete task I can responsibly commit to.", "Estimate the time and impact before making a commitment.", "Balance helping others with my own needs and offer what is sustainable."] },
  { question: "A popular suggestion could exclude quieter members. What do you do?", answers: ["Speak up for those who might be left out.", "Test how the suggestion would affect different members.", "Ask quieter members for input and adapt the suggestion together."] },
  { question: "You disagree with a respected member's advice. How would you share your view?", answers: ["State my concern directly and respectfully.", "Explain my reasoning and the evidence behind it.", "Acknowledge their perspective and explore where we can agree."] },
  { question: "Your group has one resource and several equally worthwhile requests. What guides you?", answers: ["Make a responsible decision and clearly explain it.", "Use consistent criteria to compare needs and likely outcomes.", "Look for a fair arrangement that considers everyone's circumstances."] },
] as const;