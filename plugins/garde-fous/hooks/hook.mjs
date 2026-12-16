#!/usr/bin/env node
// Point d'entrée du hook PreToolUse : appelle toujours principal() (voir garde-fous.mjs).
import { principal } from './garde-fous.mjs'

principal()
