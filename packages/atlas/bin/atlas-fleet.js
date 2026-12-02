#!/usr/bin/env node
// The container's default command: serve the fleet from /data and map it on
// the schedule in /data/fleet.yml. ATLAS_DATA and ATLAS_ASSETS move the two
// directories, for running the service outside the image.
import { ENGINE } from '../adapter/engine.js';
import { redact, startFleetService } from '../adapter/fleet.js';

const FLEET_HELP = [
  'Usage: atlas-fleet [-h|--help] [-V|--version]',
  '',
  'Serve the Atlas fleet index and refresh repositories on the schedule in fleet.yml.',
  '',
  'Options:',
  '  -h, --help     Show this help',
  '  -V, --version  Show the version',
  '',
  'Environment:',
  '  ATLAS_DATA    Directory holding fleet.yml and rendered atlas state (default: /data)',
  '  ATLAS_ASSETS  Directory holding the web assets (default: /srv/atlas)',
  '',
].join('\n');

// F-5c8496ab: inspect CLI arguments before starting the fleet service so --help/-h
// prints usage without touching /data and unexpected arguments fail with exit 2.
// F-b87c3b89: also handle --version/-V before starting the fleet service.
for (const arg of process.argv.slice(2)) {
  if (arg === '--help' || arg === '-h') {
    process.stdout.write(FLEET_HELP);
    process.exit(0);
  }
  if (arg === '--version' || arg === '-V') {
    process.stdout.write(`${ENGINE}\n`);
    process.exit(0);
  }
  process.stderr.write(`atlas-fleet: unknown argument ${arg}; atlas-fleet takes no arguments\nexit 2\n`);
  process.exit(2);
}

const dataDir = process.env.ATLAS_DATA || '/data';
const assetsDir = process.env.ATLAS_ASSETS || '/srv/atlas';

try {
  const service = await startFleetService({ dataDir, assetsDir });
  const stop = async () => {
    await service.stop();
    process.exit(0);
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
} catch (error) {
  process.stdout.write(`atlas-fleet: ${redact(error.message)}\nexit 2\n`);
  process.exit(2);
}
