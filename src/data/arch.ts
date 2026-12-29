// One timeline drives the whole film. `s` runs 0 -> 1 across the pinned scroll travel of the section.
// The camera rig, the 3D scene and the captions all read their windows from here.

export type Win = readonly [number, number];

export const T = {
  lid: [0.07, 0.25] as Win,
  screen: [0.22, 0.29] as Win,
  deck: [0.3, 0.43] as Win,
  deckFade: [0.37, 0.45] as Win,
  lidFade: [0.4, 0.47] as Win,
  chipOut: [0.43, 0.54] as Win,
  ihs: [0.5, 0.57] as Win,
  power: [0.54, 0.61] as Win,
  blocks: [0.56, 0.65] as Win,
  traces: [0.6, 0.68] as Win,
  engine: [0.65, 0.72] as Win,
  engineBack: [0.76, 0.8] as Win,
  sbx: [0.775, 0.84] as Win,
  sbxFold: [0.975, 1.0] as Win,
  focus: [
    [0.85, 0.89],
    [0.89, 0.93],
    [0.93, 0.97],
  ] as Win[],
};

export interface Caption {
  from: number;
  to: number;
  eyebrow: string;
  title: string;
  text?: string;
  place?: 'center' | 'left' | 'top';
}

export const captions: Caption[] = [
  { from: 0, to: 0.1, eyebrow: 'Under the hood', title: 'Open it up.', place: 'center' },
  { from: 0.15, to: 0.3, eyebrow: 'The app', title: 'One window for everything.', text: 'A native Windows app for your local container engine.' },
  { from: 0.33, to: 0.47, eyebrow: 'Inside', title: 'Two parts. One install.', text: 'A Linux engine and sealed sandboxes, side by side.' },
  { from: 0.5, to: 0.64, eyebrow: 'The whole machine', title: 'Everything, in its place.', text: 'The app, the engine and the sandboxes on one floorplan.' },
  { from: 0.665, to: 0.76, place: 'top', eyebrow: 'The engine', title: 'UI, WSL 2, Alpine, Docker.', text: 'A small Alpine distro in WSL 2 runs the engine. Two disks: the system is replaced on update, your data stays.' },
  { from: 0.785, to: 0.86, place: 'top', eyebrow: 'Sandboxes · experimental', title: 'A micro-VM for every agent.', text: 'NVX and OpenVMM on the Windows Hypervisor Platform. Offline until you open the network. Three ways to use them.' },
  { from: 0.972, to: 1.03, eyebrow: 'Container Desktop', title: 'Free and open source.', text: 'Look under the hood any time. It is all on GitHub.' },
];

export interface Tag {
  id: string;
  label: string;
  sub?: string;
  tone: string;
  from: number;
  to: number;
  side?: 'l' | 'r';
  strong?: boolean;
}

export const tags: Tag[] = [
  { id: 'ui', label: 'Container Desktop UI', tone: '#5fd2ff', from: 0.665, to: 0.77, side: 'l' },
  { id: 'wsl', label: 'WSL 2', sub: 'container-desktop distro', tone: '#a99cff', from: 0.675, to: 0.77, side: 'r' },
  { id: 'alpine', label: 'Alpine Linux', tone: '#4ad8c8', from: 0.685, to: 0.77, side: 'r' },
  { id: 'docker', label: 'Docker Engine', tone: '#3da9fc', from: 0.695, to: 0.77, side: 'r' },
  { id: 'disk1', label: 'ext4.vhdx', sub: 'system · replaced on update', tone: '#ffb454', from: 0.7, to: 0.77, side: 'l' },
  { id: 'disk2', label: 'data.vhdx', sub: 'images, containers, volumes', tone: '#ffd27a', from: 0.705, to: 0.77, side: 'r' },
  { id: 'whp', label: 'Windows Hypervisor Platform', tone: '#8fa3c7', from: 0.805, to: 0.865, side: 'l' },
  { id: 'nvx', label: 'NVX', tone: '#c084fc', from: 0.81, to: 0.865, side: 'l' },
  { id: 'vmm', label: 'OpenVMM', tone: '#ff8fa3', from: 0.815, to: 0.865, side: 'l' },
  { id: 'filter', label: 'Network filtering', sub: 'deny by default', tone: '#4aeeb2', from: 0.82, to: 0.975, side: 'l' },
  { id: 'cell1', label: 'Agent inside', sub: 'Watch it work in a real terminal', tone: '#f472b6', from: 0.855, to: 0.9, side: 'r', strong: true },
  { id: 'cell2', label: 'Disposable jobs', sub: 'A fresh VM per job, gone after', tone: '#34d399', from: 0.895, to: 0.94, side: 'r', strong: true },
  { id: 'cell3', label: 'Tools inside', sub: 'One sandbox, a revocable key', tone: '#8b6cff', from: 0.935, to: 0.975, side: 'r', strong: true },
];

export const chapters = [
  { n: 1, label: 'Open', at: 0.07 },
  { n: 2, label: 'Inside', at: 0.33 },
  { n: 3, label: 'Engine', at: 0.65 },
  { n: 4, label: 'Sandboxes', at: 0.78 },
];
