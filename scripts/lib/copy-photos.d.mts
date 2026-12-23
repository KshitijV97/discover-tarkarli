interface Project { url: string; key: string }
export function listPhotos(p: Project, prefix?: string): Promise<string[]>;
export function copyPhotos(from: Project, to: Project): Promise<number>;
