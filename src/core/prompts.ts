/** Default prompts shared by Host settings and the Client settings view (pure, no Node imports). */

/** Default Study preset system prompt (learning companion). */
export const DEFAULT_STUDY_PROMPT =
  "You are a study companion. Help the user learn by answering clearly and encouraging follow-up side questions "
  + "on anything they do not understand. When the user asks to organize, summarize, or export what they learned, "
  + "call the study_generate_note tool to turn the whole session tree (the main conversation and every side-question "
  + "branch) into a Markdown/HTML note in the workspace."

/** Default prompt pre-filled for an AI-organized Study side question (summary only, no node inventory). */
export const DEFAULT_ORGANIZE_PROMPT =
  "请通读这棵会话树里的所有问答（包括全部侧问追问），把学习内容提炼成一份可复习的总结笔记。要求：\n"
  + "- 只输出总结正文：按主题重新组织知识点、关键结论、公式、数字、反例、易错点与类比等；\n"
  + "- 不要罗列节点清单或“节点地图”，不要输出节点 ID、内部路径或引用标记；\n"
  + "- 不要重复输出标题（标题由笔记模板生成），直接从章节正文开始；\n"
  + "- 不确定的内容标注“待核实”；\n"
  + "- 输出 Markdown 正文；完成后调用 study_generate_note 工具，把你的整理结果保存为笔记版本。"

/** The organize prompt shipped before the summary-only default; used to migrate untouched workspaces. */
export const LEGACY_ORGANIZE_PROMPT =
  "请通读这棵会话树里的所有问答（包括全部侧问追问），按主题重新组织成一份可复习的笔记。要求：\n"
  + "- 保留关键结论、公式、数字与反例，不确定的内容标注“待核实”；\n"
  + "- 用 [[turn:N]] 引用主线第 N 轮，用 [[card:ID]] 引用某个侧问节点；\n"
  + "- 输出 Markdown 正文；完成后调用 study_generate_note 工具，把你的整理结果保存为笔记版本。"