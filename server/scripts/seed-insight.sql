/**
 * AI INSIGHT 1.0 — Seed Script (对齐 Migration 0019 真实列)
 */

-- ============ 1. 分类 ============
INSERT OR IGNORE INTO insight_categories (id, slug, name_zh, name_en, description_zh, description_en, sort_order, icon, created_at, updated_at) VALUES
('cat-news',     'ai-news',     'AI 新闻',    'AI News',    'AI 领域最新动态和公告',      'Latest announcements',   1, '📰', datetime('now'), datetime('now')),
('cat-models',   'models',      '模型动态',   'Models',     '新模型发布、性能对比、基准', 'New model releases',    2, '🤖', datetime('now'), datetime('now')),
('cat-industry', 'industry',    '行业观察',   'Industry',   'AI 产业趋势、融资、商业化',  'AI industry trends',    3, '🏢', datetime('now'), datetime('now')),
('cat-analysis', 'deep-dive',   '深度分析',   'Analysis',   'AI INSIGHT 原创深度解读',    'Original deep analysis',4, '🔍', datetime('now'), datetime('now')),
('cat-research', 'research',    '学术研究',   'Research',   'arXiv 论文解读和研究进展',   'Paper analysis',        5, '🎓', datetime('now'), datetime('now'));

-- ============ 2. 作者 ============
INSERT OR IGNORE INTO insight_authors (id, slug, display_name_zh, display_name_en, bio_zh, bio_en, role, created_at, updated_at) VALUES
('author-editor', 'ai-insight-editor', 'AI INSIGHT 编辑', 'AI INSIGHT Editor', 'AI INSIGHT 团队编辑', 'AI INSIGHT editorial team', 'editor', datetime('now'), datetime('now')),
('author-ai',     'ai-insight-ai',     'AI INSIGHT AI',   'AI INSIGHT AI',     'AI 辅助生成的草稿署名', 'AI-assisted drafts',        'ai',     datetime('now'), datetime('now'));

-- ============ 3. 专题 ============
INSERT OR IGNORE INTO insight_topics (id, slug, title_zh, title_en, summary_zh, summary_en, status, is_featured, article_count, created_at, updated_at) VALUES
('topic-agents',    'ai-agents',    'AI Agents',     'AI Agents',     'AI Agent 技术进展和应用',    'Agent progress and apps',  'active', 1, 0, datetime('now'), datetime('now')),
('topic-llm',       'llm',          '大语言模型',     'LLM',           'LLM 生态、能力边界和未来',   'LLM ecosystem',           'active', 1, 0, datetime('now'), datetime('now')),
('topic-coding',    'ai-coding',    'AI Coding',      'AI Coding',     'AI 编程助手与代码生成',      'AI coding assistants',    'active', 0, 0, datetime('now'), datetime('now')),
('topic-chips',     'ai-chips',     'AI 芯片',       'AI Chips',      'AI 专用硬件和算力平台',      'AI hardware',             'active', 0, 0, datetime('now'), datetime('now')),
('topic-multimodal','multimodal',   '多模态 AI',     'Multimodal',    '多模态大模型和跨模态能力',   'Multimodal models',       'active', 0, 0, datetime('now'), datetime('now')),
('topic-business',  'ai-business',  'AI 商业',       'AI Business',   'AI 产业落地、融资和商业模型','AI business models',      'active', 0, 0, datetime('now'), datetime('now'));

-- ============ 4. 真实新闻来源（8 个） ============
INSERT OR IGNORE INTO insight_sources (id, slug, name, source_type, parser_type, feed_url, website_url, enabled, priority, discovery_interval_min, rate_limit_per_hour, total_items, created_at, updated_at) VALUES
('src-openai',   'openai-news',     'OpenAI News',     'rss',  'rss',  'https://openai.com/news/rss.xml',                            'https://openai.com/news/',                            1, 5, 30, 60,  0, datetime('now'), datetime('now')),
('src-deepmind', 'google-deepmind', 'Google DeepMind', 'rss',  'rss',  'https://deepmind.google/discover/blog/rss.xml',              'https://deepmind.google/discover/blog/',              1, 5, 30, 60,  0, datetime('now'), datetime('now')),
('src-googleai', 'google-ai',       'Google AI',       'rss',  'rss',  'https://blog.google/innovation-and-ai/feed/',                'https://blog.google/innovation-and-ai/',              1, 5, 30, 60,  0, datetime('now'), datetime('now')),
('src-hf',       'huggingface',     'Hugging Face',    'rss',  'rss',  'https://huggingface.co/blog/feed.xml',                       'https://huggingface.co/blog/',                        1, 5, 30, 60,  0, datetime('now'), datetime('now')),
('src-nvidia',   'nvidia-ai',       'NVIDIA AI Blog',  'rss',  'rss',  'https://blogs.nvidia.com/feed/',                             'https://blogs.nvidia.com/',                            1, 5, 30, 60,  0, datetime('now'), datetime('now')),
('src-tc',       'techcrunch-ai',   'TechCrunch AI',   'rss',  'rss',  'https://techcrunch.com/category/artificial-intelligence/feed/', 'https://techcrunch.com/category/artificial-intelligence/', 1, 4, 60, 120, 0, datetime('now'), datetime('now')),
('src-verge',    'verge-ai',        'The Verge AI',    'rss',  'rss',  'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml', 'https://www.theverge.com/ai-artificial-intelligence/', 1, 4, 60, 120, 0, datetime('now'), datetime('now')),
('src-arxiv',    'arxiv-cs-ai',     'arXiv CS.AI',     'rss',  'rss',  'https://rss.arxiv.org/rss/cs.AI',                            'https://arxiv.org/list/cs.AI/recent',                 1, 3, 60, 60,  0, datetime('now'), datetime('now'));

SELECT '✓ Seed complete' as result;
