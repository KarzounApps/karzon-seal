import { handleRequest } from './handler';
import type { WorkerEnv } from './config';

export default {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleRequest(request, env);
  },
};
