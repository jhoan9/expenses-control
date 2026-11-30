import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ToastService } from '../../core/toast/toast.service';
import { IconComponent } from '../../shared/components/icon/icon.component';

@Component({
  selector: 'app-integrations-mcp-external',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <div class="page integrations">
      <div class="page-header">
        <div>
          <h1 class="page-title">MCP Externo</h1>
          <p class="page-subtitle">
            Conecta con servidores MCP externos (trii.ws u otros proveedores).
          </p>
        </div>
      </div>

      <div class="integrations-grid">
        <div class="int-card">
          <header class="int-card-head">
            <span class="int-icon mcp"><app-icon name="socket" /></span>
            <div>
              <h2>Configuración de Conexión MCP</h2>
              <p>Agrega tu proveedor MCP externo para integrar el asistente IA.</p>
            </div>
          </header>

          <div class="int-body">
            <div *ngIf="!mcpConfigs.length" class="notice info">
              <app-icon name="alert-circle" /> No hay configuraciones MCP. Haz clic en "Agregar MCP" para crear una.
            </div>

            <div *ngIf="mcpConfigs.length" class="table-container">
              <table>
                <thead>
                  <tr><th>Nombre</th><th>URL WS</th><th>Token</th><th>Conectado</th><th>Acciones</th></tr>
                </thead>
                <tbody>
                  <tr *ngFor="let c of mcpConfigs">
                    <td>{{ c.name }}</td>
                    <td>{{ c.url }}</td>
                    <td>{{ c.token.substring(0, 20) }...}</td>
                    <td *ngIf="c.connected" class="status-badge status-active">Sí</td>
                    <td *ngIf="!c.connected" class="status-badge status-pending">No</td>
                    <td class="actions-cell">
                      <button *ngIf="!c.connected" class="btn-primary btn-sm" (click)="connectMcp(c.id)">Conectar</button>
                      <button *ngIf="c.connected" class="btn-secondary btn-sm" (click)="disconnectMcp(c.id)">Desconectar</button>
                      <button class="btn-ghost btn-sm" (click)="deleteMcp(c.id)">Eliminar</button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div *ngIf="!mcpConfigs.length" class="form-group">
              <h3>Agregar nueva configuración MCP</h3>
              <p class="hint">Configura tu conexión con un proveedor MCP externo</p>
              <div class="form-group">
                <label>Nombre</label>
                <input type="text" [(ngModel)]="newMcpName" placeholder="Mi conexión MCP" required />
              </div>
              <div class="form-group">
                <label>URL WebSocket</label>
                <input type="url" [(ngModel)]="newMcpUrl" placeholder="wss://tu-mcp.com:mport/mcp" required />
              </div>
              <div class="form-group">
                <label>Token OAuth (JWT)</label>
                <input type="text" [(ngModel)]="newMcpToken" placeholder="eyJhbGci..." required />
              </div>
              <div class="form-group">
                <label>Descripción (opcional)</label>
                <input type="text" [(ngModel)]="newMcpDesc" placeholder="Descripción del servicio MCP" />
              </div>
              <div class="int-actions">
                <button class="btn-primary" (click)="createMcp()">
                  <app-icon name="connect" /> Agregar MCP Externo
                </button>
                <button class="btn-secondary" (click)="cancelMcp()">Cancelar</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Panel de estado -->
        <aside class="int-side">
          <section class="int-card compact">
            <h3>Estado de Conexión</h3>
            <p class="hint">Monitoreo en tiempo real</p>

            <div *ngIf="!mcpConfigs.length" class="notice warning">
              <app-icon name="alert-circle" /> No hay configuraciones MCP
            </div>

            <div *ngIf="mcpConnectedConfig" class="notice success">
              <app-icon name="check-circle" /> Conectado: {{ mcpConnectedConfig.name }}
            </div>

            <div *ngIf="mcpHasError" class="notice error">
              <app-icon name="alert-circle" /> {{ mcpErrorMessage }}
            </div>

            <div *ngIf="mcpConfigs.length > 0" class="message-log">
              <strong>Últimos mensajes:</strong>
              <ul class="message-list">
                <li *ngFor="let msg of mcpMessages">{{ msg }}</li>
              </ul>
            </div>
          </section>
        </aside>
      </div>
    </div>
  `,
  styleUrls: ['./integrations-mcp-external.component.scss'],
})
export class IntegrationsMcpExternalComponent implements OnInit, OnDestroy {
  // MCP External configs from storage
  mcpConfigs: any[] = [];
  mcpConnectedConfig: any | null = null;
  mcpHasError = false;
  mcpErrorMessage = '';
  mcpMessages: string[] = [];

  // New MCP configuration form
  newMcpName = '';
  newMcpUrl = 'wss://';
  newMcpToken = '';
  newMcpDesc = '';

  // WebSocket management
  private ws: WebSocket | null = null;
  private destroyed = new Subject<void>();
  private messageSubject = new Subject<string>();

  constructor(private toast: ToastService) {}

  ngOnInit(): void {
    this.loadMcpConfigs();
    this.messageSubject
      .pipe(takeUntil(this.destroyed))
      .subscribe((msg) => this.addMessage(msg));
  }

  ngOnDestroy(): void {
    this.destroyed.next();
    this.destroyed.complete();
    this.disconnectWs();
  }

  // Load configs from localStorage
  private loadMcpConfigs(): void {
    const stored = localStorage.getItem('mcp_external_configs');
    if (stored) {
      try {
        this.mcpConfigs = JSON.parse(stored);
      } catch {
        this.mcpConfigs = [];
      }
    }
  }

  private saveMcpConfigs(): void {
    localStorage.setItem('mcp_external_configs', JSON.stringify(this.mcpConfigs));
  }

  // Connect to MCP external
  connectMcp(configId: string): void {
    const config = this.mcpConfigs.find(c => c.id === configId);
    if (!config) return;

    // Mark as connecting
    config.connecting = true;
    this.saveMcpConfigs();

    const wsUrl = config.url;
    console.log('Connecting to MCP external:', wsUrl);

    this.ws = new WebSocket(wsUrl);

    const self = this;
    this.ws.onopen = function (this: WebSocket) {
      config.connected = true;
      config.connecting = false;
      config.last_connected_at = new Date().toISOString();
      self.saveMcpConfigs();
      self.toast.show('success', `Conexión exitosa a ${config.name}`);
      self.mcpConnectedConfig = config;
    };

    this.ws.onmessage = function (this: WebSocket, event: MessageEvent) {
      try {
        const data = JSON.parse(event.data);
        const msg = `📨 MCP: ${data.type}: ${data.action}`;
        self.messageSubject.next(msg);
        if (data.type === 'mcp_response' && data.success) {
          self.toast.show('success', 'Operación MCP exitosa: ' + (data.message || ''));
        }
      } catch (e) {
        self.messageSubject.next('⚠️ Mensaje sin formatear: ' + event.data);
      }
    };

    this.ws.onerror = function (this: WebSocket, event: Event) {
      const err = event.target as any;
      self.mcpHasError = true;
      self.mcpErrorMessage = '❌ Error WebSocket: ' + (err.message || 'desconocido');
      self.toast.show('error', 'Error de conexión WebSocket');
      console.error('WebSocket error:', err);
    };

    this.ws.onclose = function (this: WebSocket) {
      config.connected = false;
      config.connecting = false;
      self.saveMcpConfigs();
      self.toast.show('info', 'Conexión WebSocket cerrada');
      self.ws = null;
      self.mcpConnectedConfig = null;
    };
  }

  disconnectMcp(configId: string): void {
    const config = this.mcpConfigs.find(c => c.id === configId);
    if (!config) return;

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    config.connected = false;
    config.connecting = false;
    config.last_connected_at = null;
    this.saveMcpConfigs();

    this.toast.show('info', `Desconectado de ${config.name}`);
    this.mcpConnectedConfig = null;
  }

  deleteMcp(configId: string): void {
    if (!confirm('¿Eliminar configuración MCP externa?')) return;

    this.mcpConfigs = this.mcpConfigs.filter(c => c.id !== configId);
    this.saveMcpConfigs();
    this.toast.show('success', 'Configuración eliminada');
    if (this.mcpConnectedConfig?.id === configId) {
      this.mcpConnectedConfig = null;
    }
  }

  createMcp(): void {
    if (!this.newMcpName || !this.newMcpUrl || !this.newMcpToken) {
      this.toast.show('error', 'Por favor completa todos los campos obligatorios');
      return;
    }

    const newConfig: any = {
      id: Date.now().toString(),
      name: this.newMcpName,
      url: this.newMcpUrl,
      token: this.newMcpToken,
      connected: false,
      connecting: false,
      last_connected_at: null,
      description: this.newMcpDesc,
    };

    this.mcpConfigs.push(newConfig);
    this.saveMcpConfigs();
    this.toast.show('success', 'Configuración MCP externa agregada');

    // Reset form
    this.newMcpName = '';
    this.newMcpUrl = 'wss://';
    this.newMcpToken = '';
    this.newMcpDesc = '';
  }

  cancelMcp(): void {
    this.newMcpName = '';
    this.newMcpUrl = 'wss://';
    this.newMcpToken = '';
    this.newMcpDesc = '';
  }

  // WebSocket event handlers
  private addMessage(msg: string): void {
    this.mcpMessages.push(msg);
    if (this.mcpMessages.length > 10) {
      this.mcpMessages.shift();
    }
  }

  disconnectWs(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}