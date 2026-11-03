import { boardSoundsPerPage, type BoardColumns } from './boardNavigation.ts';

export type BoardRevealPlan = { page: number; loadedCount: number; rowIndex: number };

export function boardRevealPlan(input: {
  padIndex: number;
  navigation: 'pages' | 'scroll';
  columns: BoardColumns;
  loadedCount: number;
}): BoardRevealPlan {
  const padIndex = Math.max(0, Math.floor(input.padIndex));
  const perPage = boardSoundsPerPage(input.columns);
  return input.navigation === 'pages'
    ? { page: Math.floor(padIndex / perPage), loadedCount: input.loadedCount, rowIndex: Math.floor((padIndex % perPage + 1) / input.columns) }
    : { page: 0, loadedCount: Math.max(input.loadedCount, padIndex + 1), rowIndex: Math.floor((padIndex + 1) / input.columns) };
}
