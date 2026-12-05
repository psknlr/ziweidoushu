/**
 * @ziwei/nutrition: the ZiXi Precision Nutrition Engine (ZPNE).
 *
 * Deterministic TypeScript, no network and no model calls: a versioned policy registry, country packs, energy
 * and target estimation, the FoodGraph, safety checks, the Z-AMONO meal optimiser, adaptive models, ZiXi Hawker
 * and the dual-layer food-wellness knowledge. See docs/nutrition.md.
 */
export * from './ontology.js';
export * from './registry.js';
export * from './policies/index.js';
export * from './packs.js';
export * from './energy.js';
export * from './foodgraph/index.js';
export * from './safety.js';
export * from './targets.js';
export * from './optimiser.js';
export * from './adaptive.js';
export * from './hawker.js';
export * from './nutrigrade.js';
export * from './solar-terms.js';
export * from './wellness.js';
export * from './twin.js';
export * from './log.js';
export * from './briefing.js';
export * from './chat-context.js';
export * from './bench.js';
