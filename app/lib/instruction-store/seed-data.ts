export interface SeedSource {
  id: string;
  yaml: string;
}

export const seedSources: SeedSource[] = [
  {
    id: 'pasta-dinner',
    yaml: `id: pasta-dinner
name: Pasta Dinner
type: recipe
ingredients:
  - Spaghetti
  - Marinara sauce
  - Parmesan
tools:
  - Large pot
  - Colander
estimated_duration: 30m
steps:
  - id: boil-water
    text: Bring a large pot of salted water to a boil
    duration: 10m
  - id: cook-pasta
    text: Add the spaghetti and cook until al dente
    duration: 8m
  - id: drain-pasta
    text: Drain the pasta in a colander
  - id: combine
    text: Toss the pasta with marinara sauce and top with Parmesan
    group: finish-parallel
  - id: set-table
    text: Set the table for dinner
    group: finish-parallel
`,
  },
  {
    id: 'morning-chore',
    yaml: `id: morning-chore
name: Morning Chore
tags:
  - daily
tools:
  - Cloth
  - Trash bag
estimated_duration: 15m
steps:
  - id: make-bed
    text: Make the bed
    duration: 2m
  - id: clear-desk
    text: Clear the desk of yesterday's clutter
  - id: tidy-room
    text: Tidy up any stray items
    optional: true
  - id: remove-trash
    text: Take out the trash
`,
  },
];
