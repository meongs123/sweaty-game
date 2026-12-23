export const CHARACTERS = [
  { id: 'captain-comet', name: 'Captain Comet', body: 0xd9363e, suit: 0xf4f1e8, helmet: 0xd52e3a, cape: 0xf1eee4, skin: 0xb87954, hair: 0x32241f, emblem: 'star', silhouette: 'cape', stats: { speed: 1.02, accel: 1.02, handling: 1.0, boost: 1.04 } },
  { id: 'night-knight', name: 'Night Knight', body: 0x171a21, suit: 0x858b92, helmet: 0x252b36, cape: 0xe8e8e2, skin: 0xd39b73, hair: 0x211b20, emblem: 'moon', silhouette: 'ears', stats: { speed: 1.01, accel: .98, handling: 1.04, boost: 1.0 } },
  { id: 'velocity-vex', name: 'Velocity Vex', body: 0xf1c52d, suit: 0xe63832, helmet: 0xffd744, cape: 0xe73832, skin: 0xe3ab80, hair: 0x8b2822, emblem: 'bolt', silhouette: 'stream', stats: { speed: 1.03, accel: 1.05, handling: .99, boost: 1.02 } },
  { id: 'amazon-astra', name: 'Amazon Astra', body: 0xe76530, suit: 0xf1bd4a, helmet: 0xf07a2f, cape: 0xb52d37, skin: 0x9a6044, hair: 0xff7a28, female: true, emblem: 'sun', silhouette: 'tiara', stats: { speed: .99, accel: 1.01, handling: 1.03, boost: 1.02 } },
  { id: 'tide-king', name: 'Tide King', body: 0x167d83, suit: 0x24b8aa, helmet: 0x27bbaa, cape: 0x137780, skin: 0xd19a6a, hair: 0x744322, emblem: 'trident', silhouette: 'crest', stats: { speed: 1.0, accel: 1.0, handling: 1.01, boost: 1.05 } },
  { id: 'emerald-beacon', name: 'Emerald Beacon', body: 0x258652, suit: 0x172d27, helmet: 0x47d67c, cape: 0x183e2e, skin: 0x80563e, hair: 0x201f1c, emblem: 'ring', silhouette: 'glow', stats: { speed: 1.0, accel: .99, handling: 1.05, boost: 1.03 } },
  { id: 'steel-titan', name: 'Steel Titan', body: 0xb6bec7, suit: 0xd4d8da, helmet: 0xc7cdd2, cape: 0xc6383b, skin: 0x9f7054, hair: 0x514b48, emblem: 'shield', silhouette: 'armor', stats: { speed: 1.04, accel: .97, handling: .98, boost: 1.0 } },
  { id: 'shadow-lynx', name: 'Shadow Lynx', body: 0x713ec0, suit: 0x211a31, helmet: 0x814fd0, cape: 0x36224e, skin: 0xc58e6e, hair: 0x201726, female: true, emblem: 'paw', silhouette: 'ears', stats: { speed: 1.01, accel: 1.0, handling: 1.04, boost: 1.01 } },
];

export function characterById(id) {
  return CHARACTERS.find(character => character.id === id) || CHARACTERS[0];
}
