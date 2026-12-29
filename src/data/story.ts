import overview from '../assets/shots/overview.webp';
import gpu from '../assets/shots/gpu.webp';
import containers from '../assets/shots/containers.webp';
import compose from '../assets/shots/compose.webp';
import volumes from '../assets/shots/volumes.webp';
import logs from '../assets/shots/drawer-logs.webp';
import terminal from '../assets/shots/drawer-terminal.webp';
import files from '../assets/shots/drawer-files.webp';
import stats from '../assets/shots/drawer-stats.webp';
import layers from '../assets/shots/layers.webp';
import scan from '../assets/shots/scan.webp';
import security from '../assets/shots/security.webp';
import topology from '../assets/shots/topology.webp';
import trace from '../assets/shots/trace.webp';
import azure from '../assets/shots/azure.webp';
import mcp from '../assets/shots/mcp.webp';
import agents from '../assets/shots/agents.webp';
import sandboxes from '../assets/shots/sandboxes.webp';

export interface Screen {
  image: ImageMetadata;
  alt: string;
  label: string;
}

export interface Chapter {
  id: string;
  num: string;
  kicker: string;
  title: [string, string];
  text: string;
  chips: string[];
  badge?: string;
  /** Gradient used for the headline and the glow behind the window (same pairs as the films). */
  g1: string;
  g2: string;
  screens: Screen[];
}

// One chapter per beat of the story. Edit this file to add what a new release brings:
// drop the screenshot in src/assets/shots (npm run shots) and add a screen or a chapter here.
export const chapters: Chapter[] = [
  {
    id: 'overview',
    num: '01',
    kicker: 'Overview',
    title: ['The pulse', 'of your engine.'],
    text: 'Live CPU, memory, network and disk for the engine and every single container. Down to the GPU each one is given.',
    chips: ['Live charts', 'Top consumers', 'GPU per container'],
    g1: '#22d3ee',
    g2: '#7c5cff',
    screens: [
      { image: overview, alt: 'Overview page with live resource charts and top consumers', label: 'Overview' },
      { image: gpu, alt: 'GPU utilization and memory for two graphics cards, and which containers use them', label: 'GPU' },
    ],
  },
  {
    id: 'stacks',
    num: '02',
    kicker: 'Containers & Compose',
    title: ['Whole stacks.', 'One click.'],
    text: 'Compose projects are grouped. Start, stop, scale or deploy a whole app, with a preview before anything runs.',
    chips: ['Grouped by project', 'Scale services', 'Validated deploy'],
    g1: '#22d3ee',
    g2: '#7c5cff',
    screens: [
      { image: containers, alt: 'Containers grouped by Compose project with several selected', label: 'Containers' },
      { image: compose, alt: 'A Compose application with its services, scaling and actions', label: 'Compose' },
      { image: volumes, alt: 'Volumes with their size, status and reclaimable space', label: 'Volumes' },
    ],
  },
  {
    id: 'inside',
    num: '03',
    kicker: 'Inside a container',
    title: ['Logs. Shell.', 'Files. Stats.'],
    text: 'Open any container and live in it. Structured logs, a real terminal, a file browser and live charts.',
    chips: ['JSON & logfmt logs', 'Terminal', 'Upload & download', 'Live stats'],
    g1: '#f472b6',
    g2: '#fb923c',
    screens: [
      { image: logs, alt: 'Container logs with level counts and filtering', label: 'Logs' },
      { image: terminal, alt: 'An interactive terminal inside a container', label: 'Terminal' },
      { image: files, alt: 'The container file browser', label: 'Files' },
      { image: stats, alt: 'Live CPU, memory, network and disk charts for one container', label: 'Stats' },
    ],
  },
  {
    id: 'images',
    num: '04',
    kicker: 'Images & security',
    title: ['Every layer.', 'Risk at a glance.'],
    text: 'Browse the files in every layer, then scan with Trivy, Grype and Syft. All of it runs on your machine.',
    chips: ['Layer browser', 'SBOM export', 'Fixable findings'],
    g1: '#34d399',
    g2: '#22d3ee',
    screens: [
      { image: layers, alt: 'Image layers with the files each layer added or changed', label: 'Layers' },
      { image: scan, alt: 'Scan findings by severity, combined from Trivy and Grype', label: 'Scan' },
      { image: security, alt: 'Security page with severity mix, riskiest images and coverage', label: 'Security' },
    ],
  },
  {
    id: 'networks',
    num: '05',
    kicker: 'Networks',
    title: ['See it.', 'Trace it.'],
    text: 'A topology of who is on which network, a request trace that says what is wrong, and site-to-site links to Azure.',
    chips: ['Topology', 'DNS · TCP · HTTP trace', 'Azure VPN & WireGuard'],
    badge: 'Azure site-to-site is experimental',
    g1: '#60a5fa',
    g2: '#7c5cff',
    screens: [
      { image: topology, alt: 'Network topology of a Compose project', label: 'Topology' },
      { image: trace, alt: 'A request trace through DNS, TCP, routing and HTTP', label: 'Trace' },
      { image: azure, alt: 'Connecting a Docker network to Azure', label: 'Azure' },
    ],
  },
  {
    id: 'agents',
    num: '06',
    kicker: 'Agents & sandboxes',
    title: ['Bring your', 'own agent.'],
    text: 'Pair GitHub Copilot, Claude Code or any MCP client, and approve what it may do. Or give it a real microVM to play in.',
    chips: ['Three sandbox modes', 'MCP built in', 'Approvals'],
    badge: 'Sandboxes are experimental',
    g1: '#a78bfa',
    g2: '#22d3ee',
    screens: [
      { image: mcp, alt: 'MCP page with paired clients and permissions', label: 'MCP' },
      { image: agents, alt: 'Sandbox agents: run an agent inside, give it disposable jobs or tools', label: 'Agents' },
      { image: sandboxes, alt: 'Sandbox instances with their profiles and resources', label: 'Sandboxes' },
    ],
  },
];
