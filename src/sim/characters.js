// The racers. Stats are small multipliers around 1.
export const CHARACTERS = [
  { id: 'pip', name: 'Pip', species: 'Pig', tag: 'Loves mud. Hates losing.', fur: '#ffa3b8', kart: '#e8322f', trim: '#ffd23f',
    stats: { speed: 1.0, accel: 1.06, handling: 1.02, weight: 1.0 } },
  { id: 'gruff', name: 'Gruff', species: 'Goat', tag: 'Headbutts first, asks later.', fur: '#e9e4d8', kart: '#2fa84f', trim: '#f4f1e8',
    stats: { speed: 1.02, accel: 0.96, handling: 0.98, weight: 1.15 } },
  { id: 'moolah', name: 'Moolah', species: 'Cow', tag: 'Big, bold and udderly fast.', fur: '#ffffff', kart: '#ffc61a', trim: '#2b2b2b',
    stats: { speed: 1.03, accel: 0.92, handling: 0.95, weight: 1.25 } },
  { id: 'fleece', name: 'Fleece', species: 'Sheep', tag: 'Fluffy. Surprisingly vicious.', fur: '#fbf7ef', kart: '#36a9f2', trim: '#ffffff',
    stats: { speed: 0.98, accel: 1.08, handling: 1.06, weight: 0.9 } },
  { id: 'ribbit', name: 'Ribbit', species: 'Frog', tag: 'Hops every bump on purpose.', fur: '#6fd34a', kart: '#ff8a1f', trim: '#fff36b',
    stats: { speed: 0.99, accel: 1.04, handling: 1.1, weight: 0.85 } },
  { id: 'bandit', name: 'Bandit', species: 'Raccoon', tag: 'Steals items, and your lunch.', fur: '#9aa0a8', kart: '#8b4fe0', trim: '#1d1d24',
    stats: { speed: 1.01, accel: 1.0, handling: 1.03, weight: 0.95 } },
  { id: 'prickles', name: 'Prickles', species: 'Hedgehog', tag: 'Do not hug.', fur: '#c98c55', kart: '#18b3a6', trim: '#ffe7c2',
    stats: { speed: 1.0, accel: 1.02, handling: 1.04, weight: 0.92 } },
  { id: 'digby', name: 'Digby', species: 'Mole', tag: 'Cannot see. Drives anyway.', fur: '#6b4a3a', kart: '#d9a13b', trim: '#ff8fb1',
    stats: { speed: 1.04, accel: 0.98, handling: 0.97, weight: 1.08 } },
];

export const charById = id => CHARACTERS.find(c => c.id === id) || CHARACTERS[0];
