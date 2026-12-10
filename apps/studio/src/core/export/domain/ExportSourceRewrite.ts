/**
 * How a source the render's browser refused to decode was rewritten
 * before it was rendered again: its streams copied into a new
 * container (`remux`), or its video encoded again (`transcode`).
 */
export type ExportSourceRewrite = 'remux' | 'transcode';
