/** "How many can I pick?" in words, from an option group's limits. */
export function choiceRule(minSelect: number, maxSelect: number): string {
  if (minSelect === 0) return maxSelect === 1 ? "Optional: pick 1" : `Optional: up to ${maxSelect}`;
  if (minSelect === maxSelect) return `Required: pick ${minSelect}`;
  return `Required: pick ${minSelect} to ${maxSelect}`;
}
