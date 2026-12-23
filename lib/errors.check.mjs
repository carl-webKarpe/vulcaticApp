// Run with: npm run check
import assert from 'node:assert/strict';

import { friendlyError } from './errors.ts';

assert.match(friendlyError(new Error('Network request failed')), /Vulcatic server/i);
assert.match(friendlyError(new Error('Failed to fetch')), /Vulcatic server/i);
assert.equal(friendlyError(new Error('Invalid login credentials')), 'Wrong email or password.');
assert.equal(friendlyError(new Error('Email not confirmed')), 'Please confirm your email first. Check your inbox.');
assert.equal(friendlyError(new Error('JWT expired')), 'Your session expired. Please sign in again.');
assert.equal(friendlyError(null), 'Something went wrong. Please try again.');

console.log('errors OK');
