import { Injectable, OnInit, OnDestroy } from '@angular/core';
import { Subject, Observable, BehaviorSubject } from 'rxjs';
import { map, filter, takeUntil } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';

export interface WSMCPResponse {
  type: 'mcp_response';
  action: 'list_portfolio' | 'execute_operation' | 'get_info';
  success?: boolean;
  message?: string;
  data?: any;
  error?: string;
}

export interface PortfolioItem {
  id: number;
  name: string;
  type: 'expense' | 'income' | 'investment' | 'account';
  amount?: number;
  category?: string;
  date?: string;
  description?: string;
}

@Injectable({ providedIn: 'root' })
export class ChatbotService implements OnInit, OnDestroy {
  private ws: WebSocket | null = null;
  private destroyed = new Subject<void>();
  private messageSubject = new BehaviorSubject<WSMCPResponse>({
    type: 'mcp_response',
    action: 'get_info',
    success: false,
    error: 'No inicializado',
  });
  public messages$ = this.messageSubject.asObservable();

  constructor(private authService: AuthService) {}

  ngOnInit(): void {
    this.connectWebSocket();
  }

  ngOnDestroy(): void {
    this.destroyed.next();
    this.destroyed.complete();
    this.disconnect();
  }

  private connectWebSocket(): void {
    const base = environment.apiUrl.replace('/api', '');
    const token = this.authService.accessToken;
    if (!token) {
      this.messageSubject.next({
        type: 'mcp_response',
        action: 'get_info',
        success: false,
        error: 'No hay token de autenticación',
      });
      return;
    }

    const wsUrl = `${base}/ws?token=${token}`;
    this.ws = new WebSocket(wsUrl);

    this.ws.onopen = () => {
      this.messageSubject.next({
        type: 'mcp_response',
        action: 'get_info',
        success: true,
        message: 'Conexión WebSocket establecida',
      });
    };

    this.ws.onmessage = (event: MessageEvent) => {
      let data: any;
      try {
        data = event.data;
        if (typeof data === 'string') {
          data = JSON.parse(data);
        }
      } catch {
        this.messageSubject.next({
          type: 'mcp_response',
          action: 'get_info',
          success: false,
          error: 'Formato de mensaje inválido',
        });
        return;
      }

      if (!data || typeof data !== 'object') return;

      if (data.type === 'mcp_response') {
        this.messageSubject.next(data);
      } else {
        this.messageSubject.next({
          type: 'mcp_response',
          action: 'get_info',
          success: true,
          data,
        });
      }
    };

    this.ws.onerror = (error: Event & { message?: string }) => {
      this.messageSubject.next({
        type: 'mcp_response',
        action: 'get_info',
        success: false,
        error: 'Error WebSocket: ' + (error.message || 'desconocido'),
      });
    };

    this.ws.onclose = () => {
      this.messageSubject.next({
        type: 'mcp_response',
        action: 'get_info',
        success: false,
        error: 'Conexión WebSocket cerrada',
      });
    };
  }

  private disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  public sendMCP(action: 'list_portfolio' | 'execute_operation' | 'get_info', params?: any): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.messageSubject.next({
        type: 'mcp_response',
        action,
        success: false,
        error: 'No conectado al WebSocket',
      });
      return;
    }

    const message = {
      type: 'mcp',
      action,
      params,
    };

    this.ws.send(JSON.stringify(message));
  }

  public listPortfolio(): Observable<WSMCPResponse> {
    this.sendMCP('list_portfolio');
    return this.messages$.pipe(
      filter((msg): msg is WSMCPResponse => msg.type === 'mcp_response' && msg.action === 'list_portfolio')
    );
  }

  public executeOperation(params: any): Observable<WSMCPResponse> {
    this.sendMCP('execute_operation', params);
    return this.messages$.pipe(
      filter((msg): msg is WSMCPResponse => msg.type === 'mcp_response' && msg.action === 'execute_operation')
    );
  }

  public getInfo(): Observable<WSMCPResponse> {
    this.sendMCP('get_info');
    return this.messages$.pipe(
      filter((msg): msg is WSMCPResponse => msg.type === 'mcp_response' && msg.action === 'get_info')
    );
  }
}