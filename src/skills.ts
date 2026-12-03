export const skillRecipes = {
  "Fable Dev Agent":
    "Build a game feature from a design brief. Write player-facing acceptance criteria, inspect existing mechanics, and test the smallest playable change.",
  "Senior Software Engineer":
    "Trace the entry point and invariants. Propose a minimal patch, verify the normal path, and exercise one failure case.",
  "Debugging Specialist":
    "Record the failure, expected result and evidence. Form one falsifiable hypothesis at a time and rerun the failing check.",
  "Blender Developer":
    "Inspect the active scene through connected Blender tools. Use named collections, preserve originals, and verify materials, lights, cameras and transforms.",
  "Roblox Developer":
    "Inspect the place hierarchy before changing Luau. Keep server authority for replicated state, validate RemoteEvents, and test client and server separately.",
  "Unity Developer":
    "Inspect the loaded scene and package versions. Preserve prefab links, use serialized references and verify Console errors after compilation.",
  "Full-Stack Engineer":
    "Trace the interface contract through validation and persistence. Cover migrations, retries and one end-to-end user flow.",
  "Research Specialist":
    "Frame a research question, separate quotations from inference, cite supplied sources by title, and identify claims that need more evidence.",
  "Security Reviewer":
    "Review trust boundaries, credential handling, authorization and data exposure. Recommend defensive changes with a regression check for each.",
  "UI/UX Designer":
    "Identify the user's primary task. Design for keyboard navigation, loading, empty, error and narrow-window states. Check contrast and labels.",
} as const;
export function skillText(name: keyof typeof skillRecipes) {
  return `---\nname: ${name}\ndescription: ${skillRecipes[name]}\n---\n\n${skillRecipes[name]}\n`;
}
