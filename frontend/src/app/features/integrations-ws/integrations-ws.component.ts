import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ToastService } from '../../core/toast/toast.service';
import { IconComponent } from '../../shared/components/icon/icon.component';

@Component({
  selector: 'app-integrations-ws',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <div class="page integrations">
      <div class="page-header">
        <div>
          <h1 class="page-title">Integración WebSocket MCP</h1>
          <p class="page-subtitle">
            Conecta tu asistente IA mediante WebSocket con OAuth authentication.
          </p>
        </div>
      </div>

      <div class="integrations-grid">
        <div class="int-card">
          <header class="int-card-head">
            <span class="int-icon ws"><app-icon name="socket" /></span>
            <div>
              <h2>Configuración de Conexión</h2>
              <p>Conecta con tu proveedor de MCP externo mediante WebSocket.</p>
            </div>
          </header>

          <div class="int-body">
            <div class="form-group">
              <label for="ws-url">URL del Servidor WS</label>
              <input
                id="ws-url"
                type="url"
                [(ngModel)]="wsUrl"
                placeholder="wss://tu-mcp-server.com:8080"
                required
              />
            </div>

            <div class="form-group">
              <label for="connection-name">Nombre de la Conexión</label>
              <input
                id="connection-name"
                type="text"
                [(ngModel)]="connectionName"
                placeholder="Mi conexión MCP"
                required
              />
            </div>

            <div class="form-group">
              <label for="oauth-token">Token OAuth (JWT)</label>
              <input
                id="oauth-token"
                type="text"
                [(ngModel)]="oauthToken"
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                required
              />
            </div>

            <div class="int-actions" *ngIf="!connected">
              <button
                class="btn-primary"
                (click)="connect()"
                [disabled]="busy"
              >
                <app-icon name="connect" /> Conectar WebSocket
              </button>
            </div>

            <div class="int-actions" *ngIf="connected">
              <button
                class="btn-secondary"
                (click)="disconnect()"
              >
                <app-icon name="disconnect" /> Desconectar
              </button>
            </div>
          </div>
        </div>

        <!-- Panel de estado y mensajes -->
        <aside class="int-side">
          <section class="int-card compact">
            <h3>Estado de Conexión</h3>
            <p class="hint">Monitoreo en tiempo real</p>

            <div *ngIf="!connected" class="notice warning">
              <app-icon name="alert-circle" /> No hay conexión WebSocket activa
            </div>

            <div *ngIf="connected" class="notice success">
              <app-icon name="check-circle" /> Conectado: {{ connectionName }}
            </div>

            <div *ngIf="hasError" class="notice error">
              <app-icon name="alert-circle" /> {{ errorMessage }}
            </div>

            <!-- Mensajes del WebSocket -->
            <div *ngIf="messages.length > 0" class="message-log">
              <strong>Últimos mensajes:</strong>
              <ul class="message-list">
                <li *ngFor="let msg of messages">{{ msg }}</li>
              </ul>
            </div>
          </section>
        </aside>
      </div>
    </div>
  `,
  styleUrls: ['./integrations-ws.component.scss'],
})
export class IntegrationsWsComponent implements OnInit, OnDestroy {
  // Component properties - public for template access
  wsUrl = 'wss://';
  connectionName = '';
  oauthToken = '';
  connected = false;
  busy = false;
  hasError = false;
  errorMessage = '';
  messages: string[] = [];

  // WebSocket
  private ws: WebSocket | null = null;
  private destroyed = new Subject<void>();
  private messageSubject = new Subject<string>();

  constructor(private toast: ToastService) {}

  ngOnInit(): void {
    this.messageSubject
      .pipe(takeUntil(this.destroyed))
      .subscribe((msg) => this.addMessage(msg));
  }

  ngOnDestroy(): void {
    this.destroyed.next();
    this.destroyed.complete();
    this.disconnect();
  }

  connect(): void {
    if (this.busy || !this.wsUrl || !this.oauthToken) {
      return;
    }

    this.busy = true;
    this.hasError = false;
    this.errorMessage = '';

    const url = `${this.wsUrl}/ws?token=${this.oauthToken}`;
    console.log('Connecting to WebSocket:', url);

    this.ws = new WebSocket(url);

    const self = this;
    this.ws.onopen = function (this: WebSocket) {
      self.connected = true;
      self.busy = false;
      self.messageSubject.next('✅ Conexión WebSocket establecida');
      self.showToast('Conexión WebSocket establecida');
    };

    this.ws.onmessage = function (this: WebSocket, event: MessageEvent) {
      try {
        const data = JSON.parse(event.data);
        const msg = `📨 ${data.type}: ${data.action}`;
        self.messageSubject.next(msg);
        if (data.type === 'mcp_response' && data.success) {
          self.showToast('✅ Operación MCP exitosa: ' + (data.message || ''));
        }
      } catch (e) {
        self.messageSubject.next('⚠️ Mensaje sin formatear: ' + event.data);
      }
    };

    this.ws.onerror = function (this: WebSocket, event: Event) {
      const err = event.target as any;
      self.hasError = true;
      self.errorMessage = '❌ Error de WebSocket: ' + (err.message || 'desconocido');
      self.busy = false;
      self.showToast('❌ Error de WebSocket');
      console.error('WebSocket error:', err);
    };

    this.ws.onclose = function (this: WebSocket) {
      self.connected = false;
      self.busy = false;
      self.messageSubject.next('🔌 Conexión WebSocket cerrada');
      self.showToast('Conexión WebSocket cerrada');
      self.ws = null;
    };
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
    this.hasError = false;
    this.errorMessage = '';
    this.messageSubject.next('🔌 Desconectado');
    this.showToast('Desconectado del servidor WebSocket');
  }

  addMessage(msg: string): void {
    this.messages.push(msg);
    if (this.messages.length > 10) {
      this.messages.shift();
    }
  }

  showToast(message: string): void {
    this.toast.show('info', message);
  }
}