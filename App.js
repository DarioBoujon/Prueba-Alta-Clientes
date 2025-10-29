import React, { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signInAnonymously } from 'firebase/auth';
import { getFirestore, collection, doc, onSnapshot, query, setDoc, deleteDoc, updateDoc, getDocs } from 'firebase/firestore';

// --- CONSTANTES GLOBALES Y CONFIGURACIÓN (Dependen del entorno de Canvas) ---
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : null;
const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;

// Opciones obligatorias para el campo 'situacion'
const SITUACION_OPTIONS = ["Titular", "Contratado", "Baja"];
// Opciones obligatorias para el campo 'sector'
const SECTOR_OPTIONS = ["EJEC", "HCD"]; 

// Estructura de Clientes de Mockup
const MOCK_CLIENTS = [
  { legajo: 1001, apellido: 'Gómez', nombre: 'Laura', cuil: 20123456789, fecNac: '1990-05-15', domicilio: 'Calle Falsa 123', celular: 5551001, sector: 'EJEC', situacion: 'Titular', cbuAlias: 'LAURA.CBU', sexo: 'Femenino' },
  { legajo: 1002, apellido: 'Fernández', nombre: 'Mario', cuil: 20987654321, fecNac: '1985-11-20', domicilio: 'Av. Siempre Viva 42', celular: 5551002, sector: 'HCD', situacion: 'Contratado', cbuAlias: 'MARIO.ALIAS', sexo: 'Masculino' },
];

// --- Componentes Auxiliares del Módulo de Clientes ---
const Header = ({ title }) => (
  <header className="bg-blue-700 text-white p-4 shadow-lg sticky top-0 z-10">
    <div className="flex justify-between items-center max-w-7xl mx-auto">
      <h1 className="text-2xl font-bold">{title}</h1>
    </div>
  </header>
);

const LoadingIndicator = ({ message }) => (
  <div className="flex justify-center items-center p-8">
    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
    <p className="ml-3 text-gray-600">{message}</p>
  </div>
);

// Componente de Formulario de Cliente (Para Altas y Modificaciones)
const ClientForm = ({ db, appId, clientToEdit, setClientToEdit, onSave }) => {
  const isEditing = !!clientToEdit;
  const initialData = {
    legajo: '', apellido: '', nombre: '', cuil: '', fecNac: '', domicilio: '',
    celular: '', sector: '', situacion: '', cbuAlias: '', sexo: ''
  };
  const [formData, setFormData] = useState(clientToEdit || initialData);
  const [error, setError] = useState(null);

  useEffect(() => {
    setFormData(clientToEdit || initialData);
  }, [clientToEdit]);

  const handleChange = (e) => {
    const { name, value, type } = e.target;
    const finalValue = type === 'number' ? (value === '' ? '' : parseFloat(value)) : value;
    setFormData(prev => ({ ...prev, [name]: finalValue }));
  };

  const validateForm = () => {
    // Todos obligatorios, excepto cbuAlias
    const requiredFields = ['legajo', 'apellido', 'nombre', 'cuil', 'fecNac', 'sexo', 'celular', 'sector', 'situacion', 'domicilio'];
    
    for (const field of requiredFields) {
        if (!formData[field]) {
            let fieldNameDisplay = field.charAt(0).toUpperCase() + field.slice(1);
            if (field === 'fecNac') fieldNameDisplay = 'Fecha de Nacimiento';
            if (field === 'domicilio') fieldNameDisplay = 'Domicilio';
            
            setError(`El campo '${fieldNameDisplay}' es obligatorio.`);
            return false;
        }
    }

    if (!SITUACION_OPTIONS.includes(formData.situacion)) {
        setError('Debe seleccionar una Situación válida: Titular, Contratado o Baja.');
        return false;
    }
    if (!SECTOR_OPTIONS.includes(formData.sector)) {
        setError('Debe seleccionar un Sector válido: EJEC o HCD.');
        return false;
    }
    setError(null);
    return true;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    try {
      const clientRef = isEditing
        ? doc(db, `/artifacts/${appId}/public/data/clients`, clientToEdit.id)
        : doc(collection(db, `/artifacts/${appId}/public/data/clients`));

      const dataToSave = { ...formData };
      
      if (isEditing) {
        delete dataToSave.id; 
        await updateDoc(clientRef, dataToSave);
      } else {
        await setDoc(clientRef, dataToSave);
      }

      onSave(isEditing ? 'modificado' : 'dado de alta', dataToSave.nombre);
      setClientToEdit(null); 
    } catch (e) {
      console.error("Error al guardar cliente:", e);
      setError(`Error al guardar: ${e.message}`);
    }
  };

  const inputClass = "mt-1 w-full p-3 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500 transition duration-150";

  return (
    <div className="fixed inset-0 bg-gray-900 bg-opacity-75 flex justify-center items-center z-50 p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl my-8 flex flex-col max-h-[90vh]">
        
        <div className="p-6 border-b border-gray-100 flex justify-between items-center sticky top-0 bg-white z-20 rounded-t-xl">
          <h2 className="text-xl font-bold text-blue-700">
            {isEditing ? 'Modificar Datos de Cliente' : 'Dar de Alta Nuevo Cliente'}
          </h2>
          <button onClick={() => setClientToEdit(null)} className="text-gray-400 hover:text-red-500">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSave} className="flex flex-col h-full">
            <div className="p-6 space-y-4 overflow-y-auto flex-grow">
                {error && <p className="text-red-600 bg-red-100 p-3 rounded-lg text-sm">{error}</p>}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* 1. Legajo */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Legajo * (Numérico)</label>
                        <input type="number" name="legajo" value={formData.legajo} onChange={handleChange} className={inputClass} required disabled={isEditing} />
                    </div>
                    {/* 2. Apellido */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Apellido *</label>
                        <input type="text" name="apellido" value={formData.apellido} onChange={handleChange} className={inputClass} required />
                    </div>
                    {/* 3. Nombre */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Nombre *</label>
                        <input type="text" name="nombre" value={formData.nombre} onChange={handleChange} className={inputClass} required />
                    </div>
                    {/* 4. CUIL */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700">CUIL * (Numérico)</label>
                        <input type="number" name="cuil" value={formData.cuil} onChange={handleChange} className={inputClass} required />
                    </div>
                    {/* 5. Fecha de Nacimiento */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Fecha de Nacimiento *</label>
                        <input type="date" name="fecNac" value={formData.fecNac} onChange={handleChange} className={inputClass} required />
                    </div>
                    {/* 6. Sexo */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Sexo *</label>
                        <select name="sexo" value={formData.sexo} onChange={handleChange} className={inputClass} required>
                            <option value="">Seleccionar</option>
                            <option value="Masculino">Masculino</option>
                            <option value="Femenino">Femenino</option>
                            <option value="Otro">Otro</option>
                        </select>
                    </div>
                    {/* 7. Celular */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Celular * (Numérico)</label>
                        <input type="number" name="celular" value={formData.celular} onChange={handleChange} className={inputClass} required />
                    </div>
                    {/* 8. Sector */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Sector *</label>
                        <select name="sector" value={formData.sector} onChange={handleChange} className={inputClass} required>
                            <option value="">Seleccionar sector...</option>
                            {SECTOR_OPTIONS.map(option => (
                                <option key={option} value={option}>{option}</option>
                            ))}
                        </select>
                    </div>
                    {/* 9. Situación */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Situación *</label>
                        <select name="situacion" value={formData.situacion} onChange={handleChange} className={inputClass} required>
                            <option value="">Seleccionar situación...</option>
                            {SITUACION_OPTIONS.map(option => (
                                <option key={option} value={option}>{option}</option>
                            ))}
                        </select>
                    </div>
                    {/* 10. CBU / Alias (Opcional) */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700">CBU / Alias</label>
                        {/* NO tiene 'required' */}
                        <input type="text" name="cbuAlias" value={formData.cbuAlias} onChange={handleChange} className={inputClass} />
                    </div>

                </div>
                 {/* Domicilio (Siempre se muestra abajo para ocupar el ancho completo) */}
                <div>
                    <label className="block text-sm font-medium text-gray-700">Domicilio *</label>
                    <input type="text" name="domicilio" value={formData.domicilio} onChange={handleChange} className={inputClass} required />
                </div>
            </div>

            <div className="p-6 border-t border-gray-100 bg-white z-20 sticky bottom-0 rounded-b-xl">
                <button
                    type="submit"
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-5 rounded-lg shadow-md transition duration-150"
                >
                    {isEditing ? 'Guardar Cambios' : 'Registrar Cliente'}
                </button>
            </div>
        </form>
      </div>
    </div>
  );
};

// --- Módulo de Clientes Principal (Sub-componente) ---
const ClientManagement = () => {
  const [db, setDb] = useState(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [clients, setClients] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [clientToEdit, setClientToEdit] = useState(null);
  const [showNewClientForm, setShowNewClientForm] = useState(false);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState(null);
  const [userId, setUserId] = useState(null); 

  // 1. Inicialización y Autenticación de Firebase
  useEffect(() => {
    if (!firebaseConfig) {
      setError("Error: Configuración de Firebase no disponible.");
      setLoading(false);
      return;
    }

    try {
      const app = initializeApp(firebaseConfig);
      const firestore = getFirestore(app);
      const firebaseAuth = getAuth(app);
      setDb(firestore);

      const unsubscribe = firebaseAuth.onAuthStateChanged(async (user) => {
        if (user) {
          setUserId(user.uid);
        } else {
          if (initialAuthToken) {
            await signInWithCustomToken(firebaseAuth, initialAuthToken);
          } else {
            await signInAnonymously(firebaseAuth);
          }
          setUserId(firebaseAuth.currentUser?.uid || crypto.randomUUID());
        }
        setIsAuthReady(true);
        unsubscribe();
      });
    } catch (e) {
      console.error("Error al inicializar Firebase:", e);
      setError("Error al conectar con la base de datos.");
      setLoading(false);
    }
  }, []);

  // 2. Carga de Clientes (con inicialización si es necesario)
  useEffect(() => {
    if (!db || !isAuthReady) return;

    const clientsCollectionRef = collection(db, `/artifacts/${appId}/public/data/clients`);

    const initializeData = async () => {
      console.log("Inicializando datos de clientes...");
      try {
          const snapshot = await getDocs(query(clientsCollectionRef));
          if (snapshot.empty) {
            for (const client of MOCK_CLIENTS) {
              const clientRef = doc(collection(db, `/artifacts/${appId}/public/data/clients`));
              await setDoc(clientRef, client);
            }
            console.log("Datos de clientes de mock cargados.");
          }
      } catch (e) {
          console.error("Error al inicializar/leer datos:", e);
      }
    };

    const loadData = () => {
      setLoading(true);
      const q = query(clientsCollectionRef);
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const clientsList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        // Ordenamos por apellido en JS para evitar errores de índice en Firestore
        const sortedClients = clientsList.sort((a, b) => a.apellido.localeCompare(b.apellido));
        setClients(sortedClients);
        setLoading(false);
      }, (err) => {
        console.error("Error al obtener clientes:", err);
        setError("Error al cargar la lista de clientes.");
        setLoading(false);
      });
      return unsubscribe;
    };

    initializeData().then(loadData);
  }, [db, isAuthReady]);

  // 3. Funcionalidades CRUD
  const handleEditClient = (client) => {
    setClientToEdit(client);
  };

  const handleDeleteClient = async (client) => {
    if (!db) return;
    
    // NOTA: Usar custom modal en lugar de window.confirm
    const confirmDelete = window.confirm(`¿Está seguro de dar de BAJA al cliente ${client.nombre} ${client.apellido} (Legajo: ${client.legajo})? Esta acción no se puede deshacer.`);

    if (!confirmDelete) return;

    try {
      const clientRef = doc(db, `/artifacts/${appId}/public/data/clients`, client.id);
      await deleteDoc(clientRef);
      showTemporaryNotification(`Cliente ${client.nombre} ${client.apellido} dado de baja correctamente.`, 'error');
    } catch (e) {
      console.error("Error al eliminar cliente:", e);
      showTemporaryNotification(`Error al dar de baja: ${e.message}`, 'error');
    }
  };

  const handleSaveClient = (action, name) => {
    setShowNewClientForm(false);
    setClientToEdit(null);
    showTemporaryNotification(`Cliente ${name} ${action} exitosamente.`, 'success');
  };

  const showTemporaryNotification = (message, type) => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 5000);
  };

  // 4. Búsqueda y Filtro
  const filteredClients = clients.filter(client =>
    String(client.legajo)?.includes(searchTerm) ||
    String(client.cuil)?.includes(searchTerm) ||
    client.apellido?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    client.nombre?.toLowerCase().includes(searchTerm.toLowerCase())
  ).sort((a, b) => a.apellido.localeCompare(b.apellido));

  // 5. Renderizado
  if (error) {
    return (
      <div className="p-8 text-center text-red-600 bg-red-100 rounded-lg m-4">
        <h2 className="text-xl font-semibold">Error de Conexión</h2>
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 font-sans">
      <Header title="Módulo de Clientes - Gestión de Personas (CRUD)" />
      <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">

        {/* Notificación Temporal (Éxito/Error) */}
        {notification && (
          <div className={`fixed top-5 right-5 z-50 p-4 rounded-lg shadow-xl text-white font-medium ${notification.type === 'success' ? 'bg-blue-500' : 'bg-red-500'}`}>
            {notification.message}
          </div>
        )}

        {/* Controles y Búsqueda */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 bg-white p-6 rounded-xl shadow-md border border-blue-100">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por Legajo, CUIL, Apellido o Nombre..."
            className="w-full sm:w-80 p-3 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500 transition duration-150 mb-4 sm:mb-0"
          />
          <button
            onClick={() => setShowNewClientForm(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-5 rounded-lg shadow-md transition duration-150 flex items-center"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" />
            </svg>
            Dar de Alta Nuevo Cliente
          </button>
        </div>

        {/* Tabla de Clientes */}
        <div className="bg-white rounded-xl shadow-2xl overflow-hidden border border-blue-200">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-blue-50">
                <tr>
                  <th className="px-3 py-3 text-left text-xs font-bold text-blue-700 uppercase tracking-wider">Legajo</th>
                  <th className="px-3 py-3 text-left text-xs font-bold text-blue-700 uppercase tracking-wider">Nombre Completo</th>
                  <th className="px-3 py-3 text-left text-xs font-bold text-blue-700 uppercase tracking-wider hidden sm:table-cell">CUIL</th>
                  <th className="px-3 py-3 text-left text-xs font-bold text-blue-700 uppercase tracking-wider hidden sm:table-cell">Sector</th>
                  <th className="px-3 py-3 text-left text-xs font-bold text-blue-700 uppercase tracking-wider hidden md:table-cell">Situación</th>
                  <th className="px-3 py-3 text-left text-xs font-bold text-blue-700 uppercase tracking-wider hidden lg:table-cell">Fec. Nac.</th>
                  <th className="px-3 py-3 text-left text-xs font-bold text-blue-700 uppercase tracking-wider hidden lg:table-cell">Domicilio</th>
                  <th className="px-3 py-3 text-left text-xs font-bold text-blue-700 uppercase tracking-wider hidden xl:table-cell">CBU/Alias</th>
                  <th className="px-3 py-3 text-left text-xs font-bold text-blue-700 uppercase tracking-wider hidden 2xl:table-cell">Celular</th>
                  <th className="px-3 py-3 text-left text-xs font-bold text-blue-700 uppercase tracking-wider hidden 2xl:table-cell">Sexo</th>
                  <th className="px-3 py-3 text-left text-xs font-bold text-blue-700 uppercase tracking-wider">Acciones</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {loading && (
                  <tr>
                    <td colSpan="11" className="text-center py-8">
                      <LoadingIndicator message="Cargando listado de clientes..." />
                    </td>
                  </tr>
                )}
                {!loading && filteredClients.length === 0 ? (
                  <tr>
                    <td colSpan="11" className="px-6 py-4 text-center text-gray-500 italic">
                      No se encontraron clientes. {searchTerm && 'Intente otra búsqueda.'}
                    </td>
                  </tr>
                ) : (
                  filteredClients.map((client) => (
                    <tr key={client.id} className="hover:bg-gray-50 transition duration-100">
                      <td className="px-3 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{client.legajo}</td>
                      <td className="px-3 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        {client.apellido}, {client.nombre}
                      </td>
                      <td className="px-3 py-4 whitespace-nowrap text-sm text-gray-500 hidden sm:table-cell">{client.cuil}</td>
                      <td className="px-3 py-4 whitespace-nowrap text-sm text-gray-500 hidden sm:table-cell">
                        <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${client.sector === 'EJEC' ? 'bg-blue-100 text-blue-800' : 'bg-cyan-100 text-cyan-800'}`}>
                          {client.sector}
                        </span>
                      </td>
                      <td className="px-3 py-4 whitespace-nowrap text-sm text-gray-500 hidden md:table-cell">
                        <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${client.situacion === 'Titular' ? 'bg-blue-100 text-blue-800' : client.situacion === 'Contratado' ? 'bg-indigo-100 text-indigo-800' : 'bg-red-100 text-red-800'}`}>
                          {client.situacion}
                        </span>
                      </td>
                      <td className="px-3 py-4 whitespace-nowrap text-sm text-gray-500 hidden lg:table-cell">{client.fecNac}</td>
                      <td className="px-3 py-4 whitespace-nowrap text-sm text-gray-500 hidden lg:table-cell truncate max-w-xs">{client.domicilio}</td>
                      <td className="px-3 py-4 whitespace-nowrap text-sm text-gray-500 hidden xl:table-cell">{client.cbuAlias}</td>
                      <td className="px-3 py-4 whitespace-nowrap text-sm text-gray-500 hidden 2xl:table-cell">{client.celular}</td>
                      <td className="px-3 py-4 whitespace-nowrap text-sm text-gray-500 hidden 2xl:table-cell">{client.sexo}</td>
                      <td className="px-3 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                        <button
                          onClick={() => handleEditClient(client)}
                          className="text-indigo-600 hover:text-indigo-900 font-semibold"
                          aria-label={`Modificar a ${client.nombre}`}
                        >
                          Modificar
                        </button>
                        <button
                          onClick={() => handleDeleteClient(client)}
                          className="text-red-600 hover:text-red-900 font-semibold"
                          aria-label={`Dar de baja a ${client.nombre}`}
                        >
                          Baja
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal para Crear o Editar Cliente */}
      {(showNewClientForm || clientToEdit) && (
        <ClientForm
          db={db}
          appId={appId}
          clientToEdit={clientToEdit}
          setClientToEdit={(val) => {
            setClientToEdit(val);
            setShowNewClientForm(false);
          }}
          onSave={handleSaveClient}
        />
      )}
    </div>
  );
};

/**
 * Componente Principal de la Aplicación.
 * Maneja la navegación entre módulos (Clientes, Préstamos, etc.)
 */
const App = () => {
    // Puedes usar el estado para manejar qué módulo mostrar
    const [currentModule, setCurrentModule] = useState('clients');

    const handleModuleChange = (moduleName) => {
        setCurrentModule(moduleName);
    };

    const renderModule = () => {
        switch (currentModule) {
            case 'clients':
                // Renderizamos el Módulo de Clientes (ahora un sub-componente local)
                return <ClientManagement />; 
            case 'loans':
                // Aquí iría tu futuro Módulo de Préstamos
                return (
                    <div className="p-8 text-center text-blue-700">
                        <h2 className="text-3xl font-bold">Módulo de Préstamos</h2>
                        <p className="mt-2">¡Aquí es donde integrarás el próximo módulo!</p>
                    </div>
                );
            default:
                return <ClientManagement />;
        }
    };

    return (
        <div className="min-h-screen bg-gray-50 font-sans">
            <header className="bg-blue-900 text-white p-4 shadow-xl">
                <div className="flex justify-between items-center max-w-7xl mx-auto">
                    <h1 className="text-3xl font-extrabold">Sistema Central de Gestión LMS</h1>
                    <nav className="space-x-4">
                        <button 
                            onClick={() => handleModuleChange('clients')}
                            className={`px-4 py-2 rounded-lg font-semibold transition ${currentModule === 'clients' ? 'bg-blue-600' : 'hover:bg-blue-700'}`}
                        >
                            Clientes
                        </button>
                        <button 
                            onClick={() => handleModuleChange('loans')}
                            className={`px-4 py-2 rounded-lg font-semibold transition ${currentModule === 'loans' ? 'bg-blue-600' : 'hover:bg-blue-700'}`}
                        >
                            Préstamos (Futuro)
                        </button>
                    </nav>
                </div>
            </header>
            <main>
                {renderModule()}
            </main>
        </div>
    );
};

export default App;
