import {
  createLessonClaudeDriver,
  detectWorkingGlmConfig,
  runLessonAutoGeneration,
  sanitizeLessonAutoGenRequest,
  type LessonSseEvent,
} from '@/src/utils/lessonAutoGenServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function encodeSseChunk(event: LessonSseEvent): Uint8Array {
  const encoder = new TextEncoder();
  return encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
}

function mapServerErrorMessage(err: unknown): { code: string; error: string } {
  const msg = err instanceof Error ? err.message : String(err || '');
  if (/abort|hủy/i.test(msg)) {
    return { code: 'ABORTED', error: 'Đã dừng quá trình thiết kế bài học.' };
  }
  if (/401|403|expired|incorrect|token|authentication/i.test(msg)) {
    return {
      code: 'AUTH_ERROR',
      error: 'Token GLM (CC_DRIVER_GLM_AUTH_TOKEN) đã hết hạn hoặc không đúng. Vui lòng cập nhật lại trong Settings > Secrets.',
    };
  }
  if (/ENOENT|claude/i.test(msg) && /spawn/i.test(msg)) {
    return {
      code: 'CLAUDE_CLI_NOT_FOUND',
      error: 'Không tìm thấy Claude Code CLI trên máy chủ.',
    };
  }
  if (/timeout|timed out/i.test(msg)) {
    return {
      code: 'TIMEOUT',
      error: 'Quá trình tìm tài liệu và soạn bài mất quá nhiều thời gian. Vui lòng thử lại.',
    };
  }
  return {
    code: 'GENERATION_FAILED',
    error: msg || 'Không thể tự động thiết kế bài học lúc này. Vui lòng thử lại.',
  };
}

export async function POST(req: Request) {
  let rawBody: unknown;
  try {
    const rawText = await req.text();
    if (rawText.length > 32 * 1024) {
      return Response.json(
        { code: 'PAYLOAD_TOO_LARGE', error: 'Dữ liệu gửi lên vượt quá giới hạn cho phép.' },
        { status: 413 }
      );
    }
    rawBody = rawText ? JSON.parse(rawText) : {};
  } catch {
    return Response.json(
      { code: 'INVALID_JSON', error: 'Dữ liệu yêu cầu không đúng định dạng JSON.' },
      { status: 400 }
    );
  }

  let parsedRequest;
  try {
    parsedRequest = sanitizeLessonAutoGenRequest(rawBody);
  } catch (err) {
    return Response.json(
      {
        code: 'INVALID_REQUEST',
        error: err instanceof Error ? err.message : 'Thiếu thông tin chủ đề bài học.',
      },
      { status: 400 }
    );
  }

  const detected = await detectWorkingGlmConfig();

  if (!detected.token) {
    return Response.json(
      {
        code: 'MISSING_CC_DRIVER_TOKEN',
        error:
          'Chưa cấu hình CC_DRIVER_GLM_AUTH_TOKEN (hoặc ANTHROPIC_AUTH_TOKEN) trong Settings > Secrets để chạy GLM + Claude Code.',
      },
      { status: 503 }
    );
  }

  if (!detected.ok) {
    return Response.json(
      {
        code: 'AUTH_ERROR',
        error:
          'Token GLM (CC_DRIVER_GLM_AUTH_TOKEN) bị từ chối (HTTP 401) trên cả api.z.ai và open.bigmodel.cn. Vui lòng kiểm tra lại key trong Settings > Secrets.',
      },
      { status: 401 }
    );
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const safeEnqueue = (chunk: Uint8Array) => {
        if (closed) return;
        try {
          controller.enqueue(chunk);
        } catch {
          closed = true;
        }
      };

      const safeClose = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      const keepAliveTimer = setInterval(() => {
        safeEnqueue(encoder.encode(': keepalive\n\n'));
      }, 12_000);

      const driver = createLessonClaudeDriver(detected.token, {
        baseUrl: detected.baseUrl,
        model: detected.model,
        haikuModel: detected.haikuModel,
        provider: detected.provider,
      });

      void runLessonAutoGeneration({
        request: parsedRequest,
        driver,
        signal: req.signal,
        onEvent: (event) => {
          safeEnqueue(encodeSseChunk(event));
        },
      })
        .catch((err) => {
          const info = mapServerErrorMessage(err);
          safeEnqueue(
            encodeSseChunk({
              type: 'error',
              code: info.code,
              error: info.error,
            })
          );
        })
        .finally(() => {
          clearInterval(keepAliveTimer);
          safeClose();
        });
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
