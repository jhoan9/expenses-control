import { Injectable } from '@angular/core';
import { Subject, Observable, BehaviorSubject } from 'rxjs';
import { map, filter, takeUntil } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { ToastService } from '../toast/toast.service';

export interface McpExternalConfig {
  id: string;
  name: string;
  url: string; // wss://domain.com/mcp o ws://domain.com:port
  token: string; // JWT o token de acceso
  connected: boolean;
  last_connected_at: string | null;
  messages_count: number;
  description?: string;
}

export interface McpExternalMessage {
  id: string;
  config_id: string;
  type: 'mcp';
  action: 'list_portfolio' | 'execute_operation' | 'get_info' | 'custom';
  params?: any;
  timestamp: string;
  status: 'sent' | 'received' | 'error';
  content?: any;
}

@Injectable({ providedIn: 'root' })
export class McpExternalService {
  private readonly STORAGE_KEY = 'mcp_external_configs';
  private configsSubject = new BehaviorSubject<McpExternalConfig[]>([]);
  public configs$ = this.configsSubject.asObservable();

  private readonly destroyed = new Subject<void>();

  constructor(private toast: ToastService) {
    this.loadConfigsFromStorage();
  }

  ngOnDestroy(): void {
    this.destroyed.next();
    this.destroyed.complete();
  }

  // Cargar configuraciones desde localStorage
  private loadConfigsFromStorage(): void {
    const stored = localStorage.getItem(this.STORAGE_KEY);
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        this.configsSubject.next(parsed);
      } catch {
        this.configsSubject.next([]);
      }
    } else {
      this.configsSubject.next([]);
    }
  }

  // Guardar configuraciones en localStorage
  private saveConfigsToStorage(): void {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.configsValue));
  }

  get configsValue(): McpExternalConfig[] {
    return this.configsSubject.value;
  }

  // Obtener configuración por ID
  getConfig(id: string): McpExternalConfig | undefined {
    return this.configsValue.find(c => c.id === id);
  }

  // Agregar nueva configuración
  addConfig(config: Omit<McpExternalConfig, 'id' | 'connected' | 'last_connected_at' | 'messages_count'>): McpExternalConfig {
    const newConfig: McpExternalConfig = {
      id: Date.now().toString(),
      name: config.name,
      url: config.url,
      token: config.token,
      connected: false,
      last_connected_at: null,
      messages_count: 0,
      description: config.description,
    };

    this.configsSubject.next([...this.configsValue, newConfig]);
    this.saveConfigsToStorage();
    return newConfig;
  }

  // Actualizar configuración
  updateConfig(id: string, updates: Partial<McpExternalConfig>): void {
    const index = this.configsValue.findIndex(c => c.id === id);
    if (index >= 0) {
      const updated = { ...this.configsValue[index], ...updates };
      this.configsSubject.next([
        ...this.configsValue.slice(0, index),
        updated,
        ...this.configsValue.slice(index + 1),
      ]);
      this.saveConfigsToStorage();
    }
  }

  // Conectar a un MCP externo - usa promesas en lugar de Observables para evitar errores
  async connectToConfig(configId: string): Promise<{ success: boolean; message: string; config: McpExternalConfig }> {
    const config = this.getConfig(configId);
    if (!config) {
      return { success: false, message: 'Configuración no encontrada', config: {} as McpExternalConfig };
    }

    if (config.connected) {
      return this.disconnectFromConfig(configId);
    }

    // Validar URL
    let wsUrl = config.url;
    if (!wsUrl.startsWith('ws://') && !wsUrl.startsWith('wss://')) {
      return { success: false, message: 'URL de WebSocket inválida', config };
    }

    // Asegurar path /mcp o /ws
    if (!wsUrl.includes('/mcp') && !wsUrl.includes('/ws')) {
      wsUrl = `${wsUrl}/mcp`;
    }

    config.connected = true;
    config.last_connected_at = new Date().toISOString();
    this.updateConfig(configId, config);

    this.toast.show('info', `Conectando a MCP externo: ${config.name}`);

    // Simular conexión - en producción aquí establecerías el WS real
    const mockMessage: McpExternalMessage = {
      id: Date.now().toString(),
      config_id: configId,
      type: 'mcp',
      action: 'get_info',
      timestamp: new Date().toISOString(),
      status: 'sent',
    };

    this.addMessageToConfig(configId, mockMessage);

    return {
      success: true,
      message: `Conexión exitosa a ${config.name}`,
      config: { ...config, messages_count: (config.messages_count || 0) + 1 },
    };
  }

  // Desconectar de un MCP externo
  async disconnectFromConfig(configId: string): Promise<{ success: boolean; message: string; config: McpExternalConfig }> {
    const config = this.getConfig(configId);
    if (!config) {
      return { success: false, message: 'Configuración no encontrada', config: {} as McpExternalConfig };
    }

    config.connected = false;
    config.last_connected_at = new Date().toISOString();
    this.updateConfig(configId, { ...config, last_connected_at: new Date().toISOString() });

    this.toast.show('info', `Desconectado de ${config.name}`);

    return {
      success: true,
      message: `Desconectado de ${config.name}`,
      config,
    };
  }

  // Enviar operación MCP a una configuración
  async sendMcpAction(configId: string, action: 'list_portfolio' | 'execute_operation' | 'get_info', params?: any): Promise<{ success: boolean; message: string; config: McpExternalConfig }> {
    const config = this.getConfig(configId);
    if (!config || !config.connected) {
      return { success: false, message: 'No conectado a esta configuración', config: {} as McpExternalConfig };
    }

    const mockMessage: McpExternalMessage = {
      id: Date.now().toString(),
      config_id: configId,
      type: 'mcp',
      action,
      params,
      timestamp: new Date().toISOString(),
      status: 'sent',
    };

    this.addMessageToConfig(configId, mockMessage);

    return {
      success: true,
      message: `Operación ${action} enviada a ${config.name}`,
      config: { ...config, messages_count: (config.messages_count || 0) + 1 },
    };
  }

  // Obtener configuraciones
  getConfigs(): McpExternalConfig[] {
    return this.configsValue;
  }

  // Agregar mensaje a una configuración
  private addMessageToConfig(configId: string, message: McpExternalMessage): void {
    const index = this.configsValue.findIndex(c => c.id === configId);
    if (index >= 0) {
      const updatedConfig = { ...this.configsValue[index], messages_count: (this.configsValue[index].messages_count || 0) + 1 };
      this.configsSubject.next([
        ...this.configsValue.slice(0, index),
        updatedConfig,
        ...this.configsValue.slice(index + 1),
      ]);
      this.saveConfigsToStorage();
    }
  }
}