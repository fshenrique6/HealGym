const configuredApiUrl = import.meta.env.VITE_API_URL?.replace(/\/+$/, '');
const API_BASE_URL = configuredApiUrl ? `${configuredApiUrl}/api` : '/api';

class ApiService {
  constructor() {
    this.baseURL = API_BASE_URL;
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;

    const config = {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    };

    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    try {
      const response = await fetch(url, config);
      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await response.json()
        : { message: await response.text() };

      if (!response.ok) {
        const error = new Error(data.error || data.message || 'Erro na requisição');
        error.response = { data, status: response.status };
        throw error;
      }

      return data;
    } catch (error) {
      if (
        error.message &&
        (error.message.includes('Token expirado') || error.message.includes('Token inválido'))
      ) {
        this.logout();
      }

      throw error;
    }
  }

  async requestRegistration(userData) {
    return this.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(userData),
    });
  }

  async confirmRegistration(email, code) {
    const response = await this.request('/auth/register/confirm', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    });

    if (response.token) {
      localStorage.setItem('token', response.token);
    }

    return response;
  }

  async resendRegistrationCode(email) {
    return this.request('/auth/register/resend', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async login(credentials) {
    const response = await this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });

    if (response.token) {
      localStorage.setItem('token', response.token);
    }

    return response;
  }

  async updateProfile(profileData) {
    return this.request('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(profileData),
    });
  }

  async requestEmailChange(newEmail) {
    return this.request('/auth/email-change/request', {
      method: 'POST',
      body: JSON.stringify({ newEmail }),
    });
  }

  async confirmEmailChange(code) {
    return this.request('/auth/email-change/confirm', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  }

  async resendEmailChange() {
    return this.request('/auth/email-change/resend', {
      method: 'POST',
    });
  }

  async cancelEmailChange() {
    return this.request('/auth/email-change/cancel', {
      method: 'POST',
    });
  }

  async verifyToken() {
    return this.request('/auth/verify-token', {
      method: 'POST',
    });
  }

  async forgotPassword(email) {
    return this.request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async resetPassword(token, passwordData) {
    return this.request(`/auth/reset-password/${token}`, {
      method: 'POST',
      body: JSON.stringify(passwordData),
    });
  }

  async requestAccountDeletion() {
    return this.request('/auth/request-account-deletion', {
      method: 'POST',
    });
  }

  async confirmAccountDeletion(token) {
    return this.request(`/auth/confirm-account-deletion/${token}`, {
      method: 'POST',
    });
  }

  logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  }

  async setupProfile(profileData) {
    return this.request('/users/profile-setup', {
      method: 'POST',
      body: JSON.stringify(profileData),
    });
  }

  async generateWorkout(workoutData) {
    return this.request('/workouts/generate', {
      method: 'POST',
      body: JSON.stringify(workoutData),
    });
  }

  async gerarTreinoAvulso({ foco, tempoDisponivel, chave }) {
    return this.request('/workouts/generate', {
      method: 'POST',
      body: JSON.stringify({ foco, tempoDisponivel, chave }),
    });
  }

  async getRotina() {
    return this.request('/rotina');
  }

  async getOpcoesRotina() {
    return this.request('/rotina/opcoes');
  }

  async previaRotina(corpo) {
    return this.request('/rotina/previa', {
      method: 'POST',
      body: JSON.stringify(corpo),
    });
  }

  async alternativasPrevia(corpo) {
    return this.request('/rotina/previa/alternativas', {
      method: 'POST',
      body: JSON.stringify(corpo),
    });
  }

  async salvarRotina(corpo) {
    return this.request('/rotina', {
      method: 'POST',
      body: JSON.stringify(corpo),
    });
  }

  async atualizarAgendaRotina(revisao, agenda) {
    return this.request('/rotina/agenda', {
      method: 'PATCH',
      body: JSON.stringify({ revisao, agenda }),
    });
  }

  async iniciarSessaoRotina(codigo) {
    return this.request(`/rotina/sessoes/${encodeURIComponent(codigo)}/iniciar`, {
      method: 'POST',
    });
  }

  async getMyWorkouts() {
    return this.request('/workouts/my-workouts');
  }

  async getCompletedWorkouts(de, ate) {
    const params = new URLSearchParams({ de, ate });
    return this.request(`/workouts/my-workouts?${params.toString()}`);
  }

  async getWorkout(id) {
    return this.request(`/workouts/${id}`);
  }

  async completeWorkout(id, dados = {}) {
    return this.request(`/workouts/${id}/complete`, {
      method: 'PATCH',
      body: JSON.stringify(dados),
    });
  }

  async getWorkoutExecution(id) {
    return this.request(`/workouts/${id}/execucao`);
  }

  async saveWorkoutExecution(id, dados) {
    return this.request(`/workouts/${id}/execucao`, {
      method: 'PUT',
      body: JSON.stringify(dados),
    });
  }

  async controlWorkoutExecution(id, dados) {
    return this.request(`/workouts/${id}/execucao/controle`, {
      method: 'POST',
      body: JSON.stringify(dados),
    });
  }

  pauseWorkoutBeacon(id, vistoEm) {
    const token = localStorage.getItem('token');
    fetch(`${this.baseURL}/workouts/${id}/execucao/controle`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ acao: 'pausar', vistoEm }),
      keepalive: true,
    }).catch(() => {});
  }

  async getWorkoutProgress(exercicioIds, excluirId) {
    const params = new URLSearchParams({ exercicios: exercicioIds.join(',') });
    if (excluirId) params.set('excluir', excluirId);
    return this.request(`/workouts/progresso?${params.toString()}`);
  }

  async getExerciseAlternatives(id, uid) {
    return this.request(`/workouts/${id}/exercicios/${encodeURIComponent(uid)}/alternativas`);
  }

  async getWorkoutSubstitutions(id) {
    return this.request(`/workouts/${id}/substituicoes`);
  }

  async swapExercise(id, uid, exercicioId) {
    return this.request(`/workouts/${id}/exercicios/${encodeURIComponent(uid)}/trocar`, {
      method: 'POST',
      body: JSON.stringify({ exercicioId }),
    });
  }

  async getWorkoutCycle(id) {
    return this.request(`/workouts/${id}/ciclo`);
  }

  async deleteWorkout(id) {
    return this.request(`/workouts/${id}`, {
      method: 'DELETE',
    });
  }

  async clearWorkoutHistory() {
    return this.request('/workouts', {
      method: 'DELETE',
    });
  }

  async getBodyMeasurements() {
    return this.request('/body-measurements');
  }

  async createBodyMeasurement(dados) {
    return this.request('/body-measurements', {
      method: 'POST',
      body: JSON.stringify(dados),
    });
  }

  async updateBodyMeasurement(id, dados) {
    return this.request(`/body-measurements/${id}`, {
      method: 'PUT',
      body: JSON.stringify(dados),
    });
  }

  async deleteBodyMeasurement(id) {
    return this.request(`/body-measurements/${id}`, {
      method: 'DELETE',
    });
  }

  async getHealth() {
    return this.request('/health');
  }
}

export default new ApiService();
