import qpcrService from '../services/qpcrService.js';

export const filterProfiles = async (req, res) => {
  try {
    const { syndromes, findings, symptoms, species, isAsymptomatic, riskFactors, cuadroHematico, vitalSigns, clinicalNotes, patient } = req.body || {};
    const filtered = await qpcrService.filterProfiles({
      syndromes: syndromes || [],
      findings: findings || [],
      symptoms: symptoms || [],
      species: species || 'Canino',
      isAsymptomatic: Boolean(isAsymptomatic),
      riskFactors: riskFactors || {},
      cuadroHematico: cuadroHematico || null,
      vitalSigns: vitalSigns || null,
      clinicalNotes: clinicalNotes || [],
      patient: patient || null,
    });

    return res.status(200).json({
      success: true,
      total: filtered.length,
      data: filtered,
    });
  } catch (error) {
    console.error('Error al filtrar perfiles qPCR:', error);
    return res.status(500).json({
      success: false,
      message: 'Error al filtrar perfiles qPCR con la base de datos biomédica.',
      error: error.message,
    });
  }
};

export const getProfiles = async (req, res) => {
  try {
    const { syndrome, species, search, refresh } = req.query || {};
    const profiles = await qpcrService.getAllProfiles({
      syndrome,
      species,
      search,
      forceRefresh: refresh === 'true' || refresh === true,
    });
    const observation = qpcrService.getGeneralObservation();
    return res.status(200).json({
      success: true,
      total: profiles.length,
      data: profiles,
      observation,
    });
  } catch (error) {
    console.error('Error al listar perfiles qPCR:', error);
    return res.status(500).json({
      success: false,
      message: 'Error al listar perfiles qPCR.',
      error: error.message,
    });
  }
};

export const getAgents = async (req, res) => {
  try {
    const { species, group, search, refresh } = req.query || {};
    const agents = await qpcrService.getAllAgents({
      species,
      group,
      search,
      forceRefresh: refresh === 'true' || refresh === true,
    });
    return res.status(200).json({
      success: true,
      total: agents.length,
      data: agents,
    });
  } catch (error) {
    console.error('Error al listar agentes infecciosos:', error);
    return res.status(500).json({
      success: false,
      message: 'Error al listar agentes infecciosos.',
      error: error.message,
    });
  }
};
