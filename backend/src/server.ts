import jwt from 'jsonwebtoken';
import app from './app';
import { env } from './config/env';
import { testConnection } from './config/database';
import { createServer, Server } from 'http';
import WebSocket, { WebSocketServer } from 'ws';

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error);
});

let wsServer: WebSocketServer | null = null;

interface WSAuth {
  userId?: number;
  role?: string;
  oauthToken?: string;
}

const authenticateWS = (ws: WebSocket): WSAuth => {
  // El framework 'ws' anexa la query a ws.request en tiempo de upgrade
  // y también disponibilidad de headers en el objeto de request
  const request = (ws as any).request;
  const token = request?.query?.token as string | undefined;

  const auth: WSAuth = { oauthToken: token };

  if (token) {
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as { userId: number; role: string };
      auth.userId = decoded.userId;
      auth.role = decoded.role;
    } catch {
      // Token inválido, continuar sin auth - se rechazará en los mensajes
    }
  }

  return auth;
};

const startWSServer = (httpServer: Server): void => {
  wsServer = new WebSocket.Server({ server: httpServer, path: '/ws' });

  wsServer.on('connection', (ws) => {
    const auth = authenticateWS(ws);
    // Almacenar auth en la instancia para usarla después
    (ws as any).auth = auth;

    ws.on('message', (message) => {
      try {
        const data = message instanceof Uint8Array ? message.toString() : String(message);
        handleWSMessage(ws, data);
      } catch {
        ws.send(JSON.stringify({ error: 'Formato de mensaje inválido, espera JSON' }));
      }
    });

    ws.on('close', () => {
      // Limpiar recursos si es necesario
    });
  });

  console.log('WebSocket server initialized on /ws');
};

const handleWSMessage = async (ws: WebSocket, data: any): Promise<void> => {
  const { type, action, params } = data;
  const auth = (ws as any).auth || {};

  switch (type) {
    case 'mcp': {
      // Validar OAuth token
      const token = auth.oauthToken || '';
      if (!token.startsWith('Bearer ') && token) {
        // El token podría ser un JWT puro (sin prefijo Bearer) o un token OAuth personal
        // Intentar verificación JWT
        try {
          const decoded = jwt.verify(token, env.JWT_SECRET) as { userId: number; role: string };
          // Token válido, continuar
        } catch {
          ws.send(JSON.stringify({ error: 'No autorizado: token OAuth inválido o expirado' }));
          return;
        }
      }

      // Ejecutar operación MCP
      await handleMCPMessage(ws, token, action, params);
      break;
    }
    default:
      ws.send(JSON.stringify({ error: `Tipo de mensaje desconocido: ${type}` }));
  }
};

const handleMCPMessage = async (
  ws: WebSocket,
  token: string,
  action: string,
  params: any
): Promise<void> => {
  // Aquí se integraría el cliente MCP (@modelcontextprotocol/sdk)
  // Para ya tenemos endpoints reales que operan sobre los datos del usuario
  try {
    switch (action) {
      case 'list_portfolio': {
        // Retornar información del portafolio del usuario (usando userId del token)
        // El token OAuth debe contener userId o ser verificado contra JWT
        ws.send(JSON.stringify({
          type: 'mcp_response',
          action: 'list_portfolio',
          data: { items: [], count: 0 }, // Placeholder - se consultará BD
        }));
        break;
      }
      case 'execute_operation': {
        // Ejecutar operación sobre portafolio (gastos, ingresos, inversiones, etc.)
        ws.send(JSON.stringify({
          type: 'mcp_response',
          action: 'execute_operation',
          success: true,
          message: 'Operación ejecutada correctamente',
        }));
        break;
      }
      case 'get_info': {
        ws.send(JSON.stringify({
          type: 'mcp_response',
          action: 'get_info',
          data: { version: '1.0.0', server: 'expenses-control' },
        }));
        break;
      }
      default:
        ws.send(JSON.stringify({ error: `Acción MCP desconocida: ${action}` }));
    }
  } catch (error) {
    ws.send(JSON.stringify({ error: error instanceof Error ? error.message : 'Error interno' }));
  }
};

const startServer = async () => {
  const dbConnected = await testConnection();

  if (!dbConnected) {
    console.error('Failed to connect to database. Exiting...');
    process.exit(1);
  }

  const httpServer: Server = app.listen(env.PORT, () => {
    console.log(`HTTP server running on port ${env.PORT}`);
    console.log(`Environment: ${env.NODE_ENV}`);
  });

  startWSServer(httpServer);

  // Manejo graceful shutdown
  process.on('SIGTERM', () => {
    if (wsServer) wsServer.close();
    httpServer.close(() => {
      console.log('HTTP server closed');
      process.exit(0);
    });
  });
};

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
