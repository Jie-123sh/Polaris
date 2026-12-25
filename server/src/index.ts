import cors from 'cors';
import express from 'express';
import { env } from './env';
import { errorHandler, notFound } from './middleware/error';
import { attemptsRouter } from './routes/attempts';
import { authRouter } from './routes/auth';
import { cardsRouter } from './routes/cards';
import { communityRouter } from './routes/community';
import { decksRouter } from './routes/decks';
import { documentsRouter } from './routes/documents';
import { libraryRouter } from './routes/library';
import { outlineRouter } from './routes/outline';
import { planRouter } from './routes/plan';
import { reviewRouter } from './routes/review';
import { searchRouter } from './routes/search';
import { solveRouter } from './routes/solve';
import { statsRouter } from './routes/stats';
import { wrongItemsRouter } from './routes/wrongItems';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiEnabled: env.ai.enabled, time: new Date().toISOString() });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/decks', decksRouter);
  app.use('/api/outline', outlineRouter);
  app.use('/api/cards', cardsRouter);
  app.use('/api/attempts', attemptsRouter);
  app.use('/api/review', reviewRouter);
  app.use('/api/solve', solveRouter);
  app.use('/api/wrong-items', wrongItemsRouter);
  app.use('/api/community', communityRouter);
  app.use('/api/search', searchRouter);
  app.use('/api/documents', documentsRouter);
  app.use('/api/library', libraryRouter);
  app.use('/api/plan', planRouter);
  app.use('/api/stats', statsRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

if (require.main === module) {
  createApp().listen(env.port, () => {
    console.log(`API 已启动: http://localhost:${env.port}/api/health`);
  });
}
