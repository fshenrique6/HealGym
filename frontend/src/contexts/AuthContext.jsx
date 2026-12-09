import { createContext, useContext, useState, useEffect } from 'react';
import apiService from '../services/api';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const token = localStorage.getItem('token');
        if (token) {
          const storedUser = localStorage.getItem('user');
          if (storedUser) {
            try {
              const userData = JSON.parse(storedUser);
              setUser(userData);
              setIsAuthenticated(true);
            } catch {}
          }

          const response = await apiService.verifyToken();
          if (response.valid) {
            setUser(response.user);
            setIsAuthenticated(true);
            localStorage.setItem('user', JSON.stringify(response.user));
          } else {
            apiService.logout();
          }
        }
      } catch {
        apiService.logout();
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, []);

  const login = async (credentials) => {
    try {
      setLoading(true);
      const response = await apiService.login(credentials);
      setUser(response.user);
      setIsAuthenticated(true);
      localStorage.setItem('user', JSON.stringify(response.user));
      return response;
    } finally {
      setLoading(false);
    }
  };

  const requestRegistration = async (userData) => apiService.requestRegistration(userData);

  const resendRegistration = async (email) => apiService.resendRegistrationCode(email);

  const confirmRegistration = async (email, code) => {
    try {
      setLoading(true);
      const response = await apiService.confirmRegistration(email, code);
      setUser(response.user);
      setIsAuthenticated(true);
      localStorage.setItem('user', JSON.stringify(response.user));
      return response;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    apiService.logout();
    setUser(null);
    setIsAuthenticated(false);
    localStorage.removeItem('user');
  };

  const updateUser = (userData) => {
    setUser(userData);
    localStorage.setItem('user', JSON.stringify(userData));
  };

  const needsProfileSetup = () => {
    return user && !user.profileSetupCompleted;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated,
        login,
        requestRegistration,
        confirmRegistration,
        resendRegistration,
        logout,
        updateUser,
        needsProfileSetup,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
