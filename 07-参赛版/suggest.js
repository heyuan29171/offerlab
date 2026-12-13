


const SKILL_RELATION = {
  "Redis": { same: ["Memcached", "SQLite", "MySQL"], next: ["Kafka", "RabbitMQ"], cost: "3 天", why: "结合岗位要求选一个可展示的小功能" },
  "Kafka": { same: ["RabbitMQ", "RocketMQ"], next: ["Redis", "分布式"], cost: "5 天", why: "结合岗位要求选一个可展示的小功能" },
  "RabbitMQ": { same: ["Kafka", "RocketMQ"], next: ["Redis"], cost: "3 天", why: "结合岗位要求选一个可展示的小功能" },
  "RocketMQ": { same: ["Kafka", "RabbitMQ"], next: ["Redis"], cost: "4 天", why: "结合岗位要求选一个可展示的小功能" },
  "MySQL": { same: ["SQLite", "PostgreSQL"], next: ["Redis", "Elasticsearch"], cost: "5 天", why: "结合岗位要求选一个可展示的小功能" },
  "PostgreSQL": { same: ["MySQL", "SQLite"], next: ["Redis"], cost: "4 天", why: "结合岗位要求选一个可展示的小功能" },
  "Docker": { same: ["systemd", "Kubernetes"], next: ["Kubernetes", "CI/CD"], cost: "3 天", why: "结合岗位要求选一个可展示的小功能" },
  "Kubernetes": { same: ["Docker"], next: ["CI/CD"], cost: "7 天", why: "结合岗位要求选一个可展示的小功能" },
  "React": { same: ["Vue3", "微信小程序"], next: ["TypeScript"], cost: "10 天", why: "结合岗位要求选一个可展示的小功能" },
  "Vue3": { same: ["React", "微信小程序"], next: ["TypeScript"], cost: "5 天", why: "结合岗位要求选一个可展示的小功能" },
  "微服务": { same: ["分布式", "RESTful API"], next: ["Kafka", "Docker"], cost: "10 天", why: "结合岗位要求选一个可展示的小功能" },
  "分布式": { same: ["微服务", "Kafka"], next: ["Redis"], cost: "7 天", why: "结合岗位要求选一个可展示的小功能" },
  "计算机网络": { same: ["操作系统"], next: ["Linux"], cost: "10 天", why: "结合岗位要求选一个可展示的小功能" },
  "操作系统": { same: ["计算机网络", "Linux"], next: ["systemd"], cost: "10 天", why: "结合岗位要求选一个可展示的小功能" },
  "设计模式": { same: ["数据结构与算法"], next: ["微服务"], cost: "5 天", why: "结合岗位要求选一个可展示的小功能" },
  "Elasticsearch": { same: ["MySQL"], next: [], cost: "5 天", why: "结合岗位要求选一个可展示的小功能" },
  "大数据": { same: ["数据平台"], next: [], cost: "20 天", why: "结合岗位要求选一个可展示的小功能" },
  "Java": { same: ["C++"], next: ["Spring Boot"], cost: "21 天", why: "结合岗位要求选一个可展示的小功能" },
  "Go": { same: ["C++", "Python"], next: ["微服务"], cost: "14 天", why: "结合岗位要求选一个可展示的小功能" },
  "Spring Boot": { same: ["FastAPI", "Django"], next: ["Java"], cost: "14 天", why: "结合岗位要求选一个可展示的小功能" },
  "FastAPI": { same: ["Flask", "Django", "Spring Boot"], next: ["微服务"], cost: "0 天", why: "结合岗位要求选一个可展示的小功能" },
  "AI Coding": { same: ["Prompt Engineering", "MCP"], next: ["RAG", "Agent 框架"], cost: "0 天", why: "结合岗位要求选一个可展示的小功能" },
  "RAG": { same: ["LLM API", "Agent 框架"], next: ["Prompt Engineering"], cost: "5 天", why: "结合岗位要求选一个可展示的小功能" },
  "CI/CD": { same: ["Git", "Jenkins"], next: ["Docker"], cost: "3 天", why: "结合岗位要求选一个可展示的小功能" }
};

const ROLE_HINTS = [
  { kw: ["后端","服务端","backend"], roles: ["后端开发", "服务端开发", "Java 后端", "Python 后端", "C++ 后端"], note: "按具体岗位核对要求" },
  { kw: ["全栈","fullstack"], roles: ["全栈开发", "Web 全栈"], note: "按具体岗位核对要求" },
  { kw: ["算法","机器学习","AI"], roles: ["算法工程师", "机器学习工程师", "推荐算法", "CV 算法"], note: "按具体岗位核对要求" },
  { kw: ["数据","大数据"], roles: ["数据开发", "数据平台", "数据仓库", "ETL 开发"], note: "按具体岗位核对要求" },
  { kw: ["客户端","安卓","Android","iOS"], roles: ["Android 开发", "iOS 开发", "客户端开发"], note: "按具体岗位核对要求" },
  { kw: ["嵌入式","车载","车云"], roles: ["嵌入式软件", "车载软件", "车云通讯"], note: "按具体岗位核对要求" },
  { kw: ["测试","QA"], roles: ["测试开发", "自动化测试"], note: "按具体岗位核对要求" },
  { kw: ["AI","大模型","LLM"], roles: ["AI 应用开发", "大模型应用", "AI 工程师"], note: "按具体岗位核对要求" }
];

function skillSuggest(word){
  if(!word) return [];
  const w = word.toLowerCase();
  const out = [];

  for(const k of Object.keys(CANDIDATE.skills)){
    if(k.toLowerCase().includes(w)) out.push({ key: k, level: CANDIDATE.skills[k], type: "exact" });
  }

  for(const [k, rel] of Object.entries(SKILL_RELATION)){
    if(k.toLowerCase().includes(w) || rel.same.some(s=>s.toLowerCase().includes(w))){
      out.push({ key: k, level: CANDIDATE.skills[k] ?? 0, type: "related", rel });
    }
  }

  const seen = new Set();
  return out.filter(x=>{ if(seen.has(x.key)) return false; seen.add(x.key); return true; }).slice(0, 8);
}

function roleSuggest(word){
  if(!word) return [];
  const w = word.toLowerCase();
  const hits = ROLE_HINTS.filter(r=>r.kw.some(k=>w.includes(k.toLowerCase()) || k.toLowerCase().includes(w)));
  return hits.slice(0, 3);
}

function projectSuggest(word){
  if(!word) return [];
  const w = word.toLowerCase();
  return CANDIDATE.projects.filter(p =>
    p.covers.some(c=>c.toLowerCase().includes(w)) ||
    p.name.toLowerCase().includes(w) ||
    p.stack.some(s=>s.toLowerCase().includes(w))
  ).slice(0, 4);
}

window.skillSuggest = skillSuggest;
window.roleSuggest = roleSuggest;
window.projectSuggest = projectSuggest;
window.SKILL_RELATION = SKILL_RELATION;
