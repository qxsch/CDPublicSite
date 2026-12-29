// One timeline drives the whole film. `s` runs 0 -> END across the pinned scroll travel of the section.
// The camera rig, the 3D scene and the captions all read their windows from here.

export type Win = readonly [number, number];

// The film is 1 unit for the first parts and 0.075 more for the disks. One unit is about 780svh of scrolling.
export const END = 1.075;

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
  update: [0.805, 0.845] as Win,
  sbx: [0.85, 0.915] as Win,
  sbxFold: [1.05, 1.075] as Win,
  focus: [
    [0.925, 0.965],
    [0.965, 1.005],
    [1.005, 1.045],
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
  { from: 0.665, to: 0.76, place: 'top', eyebrow: 'The engine', title: 'UI, WSL 2, Alpine, Docker.', text: 'A small Alpine distro in WSL 2 runs the engine.' },
  { from: 0.79, to: 0.862, place: 'top', eyebrow: 'Independent lifecycles', title: 'Update the engine. Keep your data.', text: 'Updates replace the system disk. Images, containers and volumes stay on their own btrfs disk.' },
  { from: 0.868, to: 0.945, place: 'top', eyebrow: 'Sandboxes · experimental', title: 'A micro-VM for every agent.', text: 'NVX and OpenVMM on the Windows Hypervisor Platform. Offline until you open the network. Three ways to use them.' },
  { from: 1.047, to: 1.105, eyebrow: 'Container Desktop', title: 'Free and open source.', text: 'Look under the hood any time. It is all on GitHub.' },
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
  { id: 'disk1', label: 'ext4.vhdx', sub: 'System · replaced on every update', tone: '#ffb454', from: 0.785, to: 0.862, side: 'l' },
  { id: 'disk2', label: 'data.vhdx', sub: 'btrfs · images, containers, volumes', tone: '#ffd27a', from: 0.795, to: 0.862, side: 'r' },
  { id: 'whp', label: 'Windows Hypervisor Platform', tone: '#8fa3c7', from: 0.88, to: 0.94, side: 'l' },
  { id: 'nvx', label: 'NVX', tone: '#c084fc', from: 0.885, to: 0.94, side: 'l' },
  { id: 'vmm', label: 'OpenVMM', tone: '#ff8fa3', from: 0.89, to: 0.94, side: 'l' },
  { id: 'filter', label: 'Network filtering', sub: 'deny by default', tone: '#4aeeb2', from: 0.895, to: 1.05, side: 'l' },
  { id: 'cell1', label: 'Agent inside', sub: 'Watch it work in a real terminal', tone: '#f472b6', from: 0.93, to: 0.975, side: 'r', strong: true },
  { id: 'cell2', label: 'Disposable jobs', sub: 'A fresh VM per job, gone after', tone: '#34d399', from: 0.97, to: 1.015, side: 'r', strong: true },
  { id: 'cell3', label: 'Tools inside', sub: 'One sandbox, a revocable key', tone: '#8b6cff', from: 1.01, to: 1.05, side: 'r', strong: true },
];

// The marks on the rail. `at` is where a mark lights up. `go` is where a click on it lands: by then the chapter's words and labels are all showing.
export const chapters = [
  { n: 1, label: 'Open', at: 0.07, go: 0.075 },
  { n: 2, label: 'Inside', at: 0.33, go: 0.36 },
  { n: 3, label: 'Engine', at: 0.65, go: 0.71 },
  { n: 4, label: 'Disks', at: 0.78, go: 0.815 },
  { n: 5, label: 'Sandboxes', at: 0.865, go: 0.9 },
];
