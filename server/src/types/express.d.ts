import 'express';

declare global {
  namespace Express {
    interface Request {
      // 由 requireAuth 中间件写入，路由里直接用，类型上保持可选
      userId?: string;
    }
  }
}
