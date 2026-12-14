# ADR-0004: NestJS with the Fastify adapter; domain code framework-free

Status: Accepted (spike S-001 gate)
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: S-001

## Context
NestJS gives dependency injection and module boundaries that help agents stay consistent. Fastify gives speed and low memory. Risk: decorator-driven structure and a class-based OpenAPI story.

## Decision
NestJS + @nestjs/platform-fastify. Business rules in domain/ are plain TypeScript with no @nestjs/*, fastify or kysely imports; wired through useFactory providers. Workers use NestFactory.createApplicationContext in the same app. Spike S-001 must pass before more modules are built.

## Consequences
If S-001 fails, fallback is plain Fastify with an explicit composition root; domain code is unaffected.

## Revisit trigger
S-001 result.
