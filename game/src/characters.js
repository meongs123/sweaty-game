export const CHARACTERS = [
  { id: 'captain-comet', name: 'Captain Comet', body: 0x2669c7, suit: 0xe54242, helmet: 0x237de2, cape: 0xd92f3f, emblem: 'star', silhouette: 'cape', stats: { speed: 1.02, accel: 1.02, handling: 1.0, boost: 1.04 } },
  { id: 'night-knight', name: 'Night Knight', body: 0x353b48, suit: 0x59616d, helmet: 0x252b36, cape: 0x171c27, emblem: 'moon', silhouette: 'ears', stats: { speed: 1.01, accel: .98, handling: 1.04, boost: 1.0 } },
  { id: 'velocity-vex', name: 'Velocity Vex', body: 0xe94435, suit: 0xffd43c, helmet: 0xf4c332, cape: 0xe73832, emblem: 'bolt', silhouette: 'stream', stats: { speed: 1.03, accel: 1.05, handling: .99, boost: 1.02 } },
  { id: 'amazon-astra', name: 'Amazon Astra', body: 0xb72e37, suit: 0xd84b40, helmet: 0xf0c64d, cape: 0xb52d37, emblem: 'sun', silhouette: 'tiara', stats: { speed: .99, accel: 1.01, handling: 1.03, boost: 1.02 } },
  { id: 'tide-king', name: 'Tide King', body: 0x167d83, suit: 0x24b8aa, helmet: 0xe4be58, cape: 0x137780, emblem: 'trident', silhouette: 'crest', stats: { speed: 1.0, accel: 1.0, handling: 1.01, boost: 1.05 } },
  { id: 'emerald-beacon', name: 'Emerald Beacon', body: 0x258652, suit: 0x172d27, helmet: 0x47d67c, cape: 0x183e2e, emblem: 'ring', silhouette: 'glow', stats: { speed: 1.0, accel: .99, handling: 1.05, boost: 1.03 } },
  { id: 'steel-titan', name: 'Steel Titan', body: 0x929ba5, suit: 0x75818c, helmet: 0xb9c2ca, cape: 0xc6383b, emblem: 'shield', silhouette: 'armor', stats: { speed: 1.04, accel: .97, handling: .98, boost: 1.0 } },
  { id: 'shadow-lynx', name: 'Shadow Lynx', body: 0x633e9b, suit: 0x29233d, helmet: 0x814fd0, cape: 0x36224e, emblem: 'paw', silhouette: 'ears', stats: { speed: 1.01, accel: 1.0, handling: 1.04, boost: 1.01 } },
];

export function characterById(id) {
  return CHARACTERS.find(character => character.id === id) || CHARACTERS[0];
}
