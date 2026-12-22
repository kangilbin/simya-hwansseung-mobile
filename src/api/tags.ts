import type { Tag } from './types';

const LABEL: Record<Tag, string> = { cheapest: '최소비용', fastest: '최단시간' };

/** "최소비용", "최단시간", 또는 둘 다 1등이면 "최소비용 · 최단시간" */
export const tagLabel = (tags: Tag[]) => tags.map((t) => LABEL[t]).join(' · ');
