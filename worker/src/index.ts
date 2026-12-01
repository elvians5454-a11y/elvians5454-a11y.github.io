import { handleTutorRequest, type TutorEnv } from './handler.ts'

export default {
  fetch(request: Request, env: TutorEnv): Promise<Response> {
    return handleTutorRequest(request, env)
  },
}
