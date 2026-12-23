// Sample slate. Like a real kit clash, the home team plays in its dark color
// and the visitors in a light one, so the two always read apart.
// `fair` is the price the simulated crowd drifts around.

const team = (name, color, ink) => ({ name, color, ink });

export const SLATE = [
  { home: team('Eagles', '#004c54', '#ffffff'), away: team('Cowboys', '#c3cedb', '#0a2352'), when: 'Sunday, 1:00 pm', fair: 62 },
  { home: team('Bills', '#0a3ba8', '#ffffff'), away: team('Chiefs', '#ff6257', '#3b0008'), when: 'Sunday, 4:25 pm', fair: 54 },
  { home: team('Lions', '#006fb3', '#ffffff'), away: team('Packers', '#ffc72c', '#1d3b2f'), when: 'Sunday, 1:00 pm', fair: 67 },
  { home: team('Seahawks', '#0e2748', '#ffffff'), away: team('49ers', '#ddbb7a', '#5e0010'), when: 'Sunday, 4:05 pm', fair: 41 },
  { home: team('Ravens', '#34198c', '#ffffff'), away: team('Steelers', '#ffde59', '#111111'), when: 'Sunday, 8:20 pm', fair: 71 },
  { home: team('Jets', '#125740', '#ffffff'), away: team('Dolphins', '#5bd8d0', '#00353a'), when: 'Monday, 8:15 pm', fair: 33 },
].map((g) => ({ ...g, id: `${g.home.name}-${g.away.name}`.toLowerCase() }));

// Made-up players for the standings page: name and profit so far this week.
export const PLAYERS = [
  ['fourth and long', 2840], ['puntgod', 1975], ['Red Zone Rae', 1410], ['two minute drill', 905],
  ['Hail Marcus', 460], ['safety blitz', 120], ['the long snapper', -85], ['wide right 91', -640],
  ['coin toss carl', -1190], ['icing the kicker', -2305],
];
