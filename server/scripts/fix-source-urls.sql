/**
 * AI INSIGHT 1.0 — 来源 URL 修正脚本
 * 更新 seed 表中的 feed_url
 */

-- OpenAI News: 可能需要换路径
UPDATE insight_sources SET feed_url = 'https://openai.com/rss.xml' WHERE slug = 'openai-news';

-- Google DeepMind: 原 URL 404，试新路径
UPDATE insight_sources SET feed_url = 'https://deepmind.google/discover/blog/feed/' WHERE slug = 'google-deepmind';

-- Google AI: 原 URL 404，试 Atom
UPDATE insight_sources SET feed_url = 'https://blog.google/innovation-and-ai/atom/' WHERE slug = 'google-ai';

-- Hugging Face: fetch failed（可能本地网络问题，Worker 应该能访问）
UPDATE insight_sources SET feed_url = 'https://huggingface.co/blog/feed.xml' WHERE slug = 'huggingface';

SELECT '✓ Source URLs updated' as result;
