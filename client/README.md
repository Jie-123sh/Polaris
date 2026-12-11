# client — Expo App

```bash
npm install
EXPO_PUBLIC_API_URL=http://<电脑局域网IP>:4000/api npx expo start
```

## 结构

| 路径 | 内容 |
|---|---|
| `app/_layout.tsx` | 根布局、登录守卫、路由栈声明 |
| `app/(auth)/` | 登录、注册 |
| `app/(tabs)/` | 卡组列表（首页）、错题本、我的 |
| `app/deck/new.tsx` | 粘贴文本 → 选题量题型 → 生成 |
| `app/deck/[id].tsx` | 卡组详情、追加题目、删除 |
| `app/quiz/[deckId]/` | 答题页、成绩页 |
| `app/review.tsx` | 今日复习（到期题） |
| `components/ui.tsx` | Button、Field、CardBox、Empty、Loading |
| `lib/api.ts` | fetch 封装、JWT 存取、错误归一 |
| `lib/auth.tsx` | 登录上下文 |
| `theme.ts` | 颜色 / 间距 / 圆角 / 字号 token |

## 约定

- 页面里不写死色值，一律从 `theme.ts` 取
- 所有请求走 `lib/api.ts`，不在页面里直接 fetch
- 新增页面要同步 `app/_layout.tsx` 的 Stack.Screen（需要标题栏时）
- 版本不一致时执行 `npx expo install --fix` 对齐 SDK
