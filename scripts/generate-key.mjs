#!/usr/bin/env node
import { randomBytes } from 'node:crypto';

const key = randomBytes(32).toString('base64url');

process.stdout.write(`${key}\n`);
