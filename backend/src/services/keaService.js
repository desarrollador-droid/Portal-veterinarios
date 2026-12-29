// Servicio de integración con Kea Tools Database API
// Documentación de referencia: https://docs.kea.tools/docs/databases/api/

import dotenv from 'dotenv';
import { calculateAgeFromBirthDate } from '../models/patientModel.js';
import { realVetName } from '../utils/vetNames.js';
import { QPCR_PROFILES_MASTER } from '../models/qpcrKnowledgeBase.js';

dotenv.config();

const DEFAULT_KEA_URL = process.env.KEA_BASE_URL || 'https://osd.kea.tools/api/v1/databases/PACIENTE';
const DEFAULT_KEA_TOKEN = process.env.KEA_API_TOKEN || 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiODY1MDgxOTRmZmUxYTQxZmVjYzNlMmJlNDhjY2YzN2JkNGY4YWY0Yjc2OWE0ZjY3ZTgyMjIxMzE2OTlhZDNhNWE2Mjk1ZTNmYzVhNGUzZGQiLCJpYXQiOjE3OTU4MTAwMDguMDY0MTE5LCJuYmYiOjE3OTU4MTAwMDguMDY0MTIyLCJleHAiOjE4MjczNDYwMDguMDU0NjM1LCJzdWIiOiI0Iiwic2NvcGVzIjpbImtlYS5kYXRhYmFzZSJdfQ.ru1fPi6dGiDaoz9Y5Fouq6AmbE3_bUpOghTG5DC93uEizRIk02F8KgBdSASDAuzC3VeL9cyxfQKwiMvcl9qjGu6BrDWR1keCAuaH2fz7tmDxJR2EnOKYyc9f0-h5aYSivcndKdK5CZqgutDkl-ndS7eXDKHATZnnxEiuEI5DsuliHIUihY7vOtgj5XVWgqZSmMmStcvX8znnVyR_TPmlmyoCTCgvrSaKkpDxeLtT4HnzoxOPBP8frNt57QGnQfhxpjrPeMlAAEoZIwfsATO-2RDfyyeL3Js5DlPZdPQ6YxGpRT_kZ9vUkq6ypmeUfNN_5m2xh3V5vpdG-SzAPSwXX3IM6O4oB4Kqn3NLhRhjPwJx4HFc4VzdL3yiipHSTqTX2TWKX-1rW4bcNoxWcA3UcX-U_mVuyr0R_x1Vejq1WDSlHk8zxHndOwRfqnqIYUjRkV2tR5q3zFBFouJEbwl7cETWVmQYuHalM8StLMq756oeFYo_Ca0DU2kBmUjGosL0vJQW8IY-6x9hiJdghWOurLPGZW7Az5PBxoLPVZOxsQyz1s5ZKIlUJp3l_NRcj48LQuyQwS8chhgGfQT8PLZSN1fl0L35ztpS3bLBciiPeQ-4_yKTQUqCj_YNeiuZlTIm34NZPpii_rJM2HHih8hqRlPgUiVvJsdXDBSzgWKUGK0';

const DEFAULT_KEA_VET_URL = process.env.KEA_VETERINARIA_URL || 'https://osd.kea.tools/api/v1/databases/VETERINARIA';
const DEFAULT_KEA_VET_TOKEN = process.env.KEA_VETERINARIA_TOKEN || 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiZjU1NmE0ZTVmMjEyMDExYTdiMDFlMTg4YzMyNWZlNzEwOTMzMzFmMDE4ZTdjMThlZjUyNjBkZDdlNzdkNGIyN2M2ZjZmNjA0M2I5OTBhODciLCJpYXQiOjE3OTU4MTI3MjcuODgwMzA5LCJuYmYiOjE3OTU4MTI3MjcuODgwMzEzLCJleHAiOjE4MjczNDg3MjcuODczMzM5LCJzdWIiOiI0Iiwic2NvcGVzIjpbImtlYS5kYXRhYmFzZSJdfQ.XzTqOJbQ-Wfp8Sj5XjwhqwiRo-wfyIYM4uJRJDW_z3zqc993fduiKrF8sDi6k8VETi7NkJ-TCVM1UbS1k-CtzdqpwhqbtO7RAaEPtG5cERGwVrlTRZmkb2e4H9qxYkEOGPukb9okHfVdyYeBcRjiRU5gOas52ksdnfe_J2wLIoKvksAXLMo7GbZOjlI20izs8c7tU3or9KSw3_RORWynTaAwQC0JzCPxSGN1tNxgRc9IijUePYTCvo4gAuhVwXoruTL7-u9zsfJ0gpVcAlGilYSPdBomNgvVfWpnzsSODL47RSVsYQPKiEqY_ZvqPQdvs-gsMWdlsh6DBCggdU2__SV8KEllTTeVWRX3_HdMXcFr7Ks4zdCD2euCw-uiEo-Lebdw1vhOR1dSr_8wI7YL9j3vKWSd2hS19ZyFM1-QyrDSucEXevabcfwAhxoUxKEXSbFXtzGUatXI65NcMyTJH9PNeUDN1S0wCIY7Fl-DecWKRVJoiSa7mLbL2_TMG1ANoXD8nAxCzFown2fnWg-L546pmMrpv6jqlvKW6I2xO1zn0Pt6OE58Yy2FoSdRJSPXiYIjp2K-KATVzp68VGSFClwz8cqUcMewqMI949zLQvfS4SekX_YVeQC5UB2AsTo8BuggdnUvHNy4XTlp7H5x4hWOqcqL0iMyme16NG9pspU';
const DEFAULT_KEA_VET_REFRESH_TOKEN = process.env.KEA_VETERINARIA_REFRESH_TOKEN || 'def50200a8c73541831de6709cb1f6454521bca19e63150ce9a9f8637a15d99da1c66e359910d5195e8f158e746315bb4fc4683f807283537469c9566e14db71ab28e282dba6d116df5d215c5c5109368671121a2b290742b4d9bd1bd3fd1406c2037a1db203bd78ed0d236b5f5bef959b435cd11b964ee2df1afe2ed4fab7b682484cf462b3b3e9c6fa1612924933a23b7f67a15cc0352e9d8b5d695224790ab4977ac26dfb8b0a60470e18ac68b2a3c932fbcefdcbd288d2455c067d2bcfeecd462d4d49e4fb41d44139b9afcd6ec58ea89124726e35cb395df220f98c416bb8c7611f5324e3c9775540a69954e74cc1207ac0381895bd24c64bf446c35e3f712b1144a58fb191caac1ad77666a3061fe15f10e43da2be93c585295b6c4084e0a8b3725f68fedbb77f7baffc808b402ecc31758c8be56741dee090df2fedda06044127759d6bf4722fb4b2b73007f6011cf9651e24009685b2e2f0fcc4528b343263a3f84cf5485eb536895bd914ef9c';

const DEFAULT_KEA_MEDICOS_URL = process.env.KEA_MEDICOS_URL || 'https://osd.kea.tools/api/v1/databases/VETERINARIO';
const DEFAULT_KEA_MEDICOS_TOKEN = process.env.KEA_MEDICOS_TOKEN || 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiYjdhOGUxOGFmMTAwMzVhNDQxNzcyMjAwNjdmMzNhMWQ2ZjRhZTQ0ZWI3YzY3ODQ4YzdiZmRlZDhhYjEwYTQyZTRmNDY0YjZmMTE5ZmI2YWMiLCJpYXQiOjE3OTQzMzE4OTMuMzE5Mjg0LCJuYmYiOjE3OTQzMzE4OTMuMzE5Mjg3LCJleHAiOjE4MjU4Njc4OTMuMzEyOTQsInN1YiI6IjQiLCJzY29wZXMiOlsia2VhLmRhdGFiYXNlIl19.fAz5YBAaHnHVu9hiHcLnpf-JGuHu4FXcPcphRJ0ZrP3TKmPN06EjRVJs_-49T1wPJOqztJhy7bEOyC6pTobFuVBV8o1eTYdAlbSBiLxzlg-3D6uO3t1TM1RQ9Ekr-i9thZeBt6ddWDdEupC0Z22G21f37Wj_XRIso4sXGXN0k281lLXqHDdoU8sxXRVYk8xZsZ0HlDqB4GqhZPaKveiFALoa8wagoLj9920Uzov_8t6xDVLjXo048_mT-lQPHMk7oXF7E5q9hNXe7oH54o3vFnqmc2AXd-kRaFeLmIFxkFZ2ec2mATbpnc-DLdlx19-cXyVruXRXPvBucBKzxj5VMFM2BQBao4N71Z10nMHACdg37tC_iuYA3tyd0JyARWWJ5PF5k_OSEIwgL2IaLo2vlPIkqYLH6S5ZHF3P6bWbjEPPuepfcem2QwreONdML6yXu94UOsrzSrVZG8Z6zDWB97PRHBPjeIVWrdDShDAhycJBY3H1zJcrKZ73CEXzbFY4EUjUOPv4vk-S_o4MJS9XsxDrKre1PdQacKjTmqAMGAymKti9-LYBBwxnxpkGXcTlmstXv9igoTs0AkZAvzDOl3NiNYhgkFMlpWZY7toGw8C1j_203ebdMyWaQdV3qlrzgDHq7lZw3_-uZXI1sWGmyr3-5UYpWE1kjLYJWg3xN38';

const DEFAULT_KEA_PERFILES_URL = process.env.KEA_PERFILES_URL || 'https://osd.kea.tools/api/v1/databases/PERFIL';
const DEFAULT_KEA_PERFILES_TOKEN = process.env.KEA_PERFILES_TOKEN || 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiMDFiNWZhODRkMjhjMjg1NWMyZjA0ODdiYmYyNTU4ZmY1NDhlM2E3NmQ0NWQ3Yjg1ZjFmNjMyZGQxMDhiYmQ2MjIzNjJlY2YwYWRlMjIzMWMiLCJpYXQiOjE3OTYxMzk0MjQuMjY2NDI2LCJuYmYiOjE3OTYxMzk0MjQuMjY2NDMsImV4cCI6MTgyNzY3NTQyNC4yNTg3NDksInN1YiI6IjQiLCJzY29wZXMiOlsia2VhLmRhdGFiYXNlIl19.WyXiGemxgXNwp1qLIOUIEwYlm7vuLPje3Rnh5ObY0HTmOq4nBk5ZNTuEuQaNlOtq2GB56W6vxiT3w6oIzIXIyX_u2uNAhoC1GFyCPe5OFPeSru9wWkls_Kn2yd-2V31U6THr_4sCnIn2hgGhLQlCx5Mu0GvsluqUNcf7ZHjJcQGP4YTffnnO2fQ0e4iD_5RApAhj3FN0vcV7u2D9d0fFEeTIqhz0Lw5ga9tuS1Kc5DEZrvA1zYG86Ro5ctu8AgOydaqTX1SNuIHInoke-_4eS-aYQlMbrY_sFZun7nUGkH9fwxVESAqWoaQ3yvCNlBw-LIbB8FMoRI-QA4SqGr2OR4qDw7feAEegfSI6rr9nptg__PdyvmF1M6mCoMw7CPeU6-l8kWvz4ndXU1_avj3u0Keqiuh4s8ooOJEQb5c4hLqoVJJeuE_rla7zV-GjJxQ4fDvk_fGWhtFsmBgvtdnvbrL0ogGFiH4BpEgnVh_WmMXRf21asjBb7wxxFs9KLtmbcu572NOpmg3IUfYEPweVRlVJDDWYMLmmJXlKoB1jaJXmn8Yog4bPZTd_FEd1QTp2Wv7kVhQ6oufwKXWIc2PfCX9bHkuyV9KavAfDjfqxdjZpTfcpn5QTsd5BOjljR235NQQoURq8hFwLfQMY_sgO0w80gK8zckLzMY6ePgiz80A';

const DEFAULT_KEA_LISTA_PRECIOS_URL = process.env.KEA_LISTA_PRECIOS_URL || 'https://osd.kea.tools/api/v1/databases/LISTA_PRECIOS';
const DEFAULT_KEA_LISTA_PRECIOS_TOKEN = process.env.KEA_LISTA_PRECIOS_TOKEN || 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiMmQ5M2U5N2Q3MDQ3ODdiNTY2M2ZjMTE4ZjJhZDNlZTVhNWQzZDYzMzQzYjZhODczZTY4NzI5YzY5YjJmMGU2NTdmYjA3Zjg0NmZiMWY3NTUiLCJpYXQiOjE3OTYxNTM2MTAuMjk4NjU3LCJuYmYiOjE3OTYxNTM2MTAuMjk4NjYsImV4cCI6MTgyNzY4OTYxMC4yOTA3NDQsInN1YiI6IjQiLCJzY29wZXMiOlsia2VhLmRhdGFiYXNlIl19.IkeLlkacrHLDeXLuNw2SIs2QIWVlu-cHfpsa_9bGSaBVyDTHSfHhWagyBC7SI4yiVpqfBNC6JVjZ53Eka0Z2C8qsDVI2nWY3WVVeniN0g2h4N56sMMPdBkOzOd_3nhAFVVhTCCoyCCK4JEAoO8aMP76OhIthT6CXqwLbbvKCe0RxnKanyg4H6VAPWwmy0ruGwDybZg1nvipPchmdGaqLrp3_m_kZ3PlGhRobrY0g4PvD8R3Xy8FZqA50nDFwrGNl8C7sqDbMMFCWytLqQsvXoYtQKYfwV_oYtpFjl3CknBbZ75KDkdkGvh1zpIOmfXDu72DlvxuxgpPZBOEpkL0ih4mfNeiLwLd8CKeekWtq0cvX61nZ3df1qZHALXCZCh7nxlQAFhsiO747KW14nQhrqANCs0R4TED8y1pY-XTldAhTUMkOOKDCKtM0pZV6uWt4KZS3YG75YgeeQ_ofdtmti8RNM743CCg4fgT_BRsjM9X6pHRCkwOCMfRLDUI1CtN_d1QQHflYsqcC8jrYrgvVHjkPCmea-Uqw3L22GqPNK3w6oTIKM6C3WE6qjuI1YF2mQI5xmrz2FmNofFRK3AfKX9qvqGcFg8xaKNqPQ2JS_GgbOp1oi2PXkcONMcXq5GiQVZhDKWhFyxjC3jjLUIbgFMOSXZh8r1mnBY7VL38VRis';

// La tabla ZZ_PLAT_AGENTE ya no existe en Kea: la relación perfil-agente viene de PERFIL_AGENTE.
// Su token se lee solo de KEA_PERFIL_AGENTE_TOKEN (.env); no se escribe en el código.
const DEFAULT_KEA_PERFIL_AGENTE_URL = 'https://osd.kea.tools/api/v1/databases/PERFIL_AGENTE';

// Columna de PACIENTE donde se guardan los enlaces a los archivos adjuntos (Cloudinary vía /api/files).
// Se puede cambiar con KEA_PACIENTE_ADJUNTOS_FIELD; si Kea rechaza la clave, se desactiva hasta reiniciar.
const getAdjuntosField = () => String(process.env.KEA_PACIENTE_ADJUNTOS_FIELD ?? 'Archivos_adjuntos').trim();
let adjuntosFieldRejected = null;

const DEFAULT_KEA_SOLICITUDES_URL = process.env.KEA_SOLICITUDES_URL || 'https://osd.kea.tools/api/v1/databases/SOLICITUD_MUESTRA';
const DEFAULT_KEA_SOLICITUDES_TOKEN = process.env.KEA_SOLICITUDES_TOKEN || 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiMzczZWY5ZWM4MDljYzUzYjViNDQxNGUzNjFkNWZmOWY0ODc4NjE4NDVhMDg5MzYyZjk5ZGNjYjdjZmNkZmNkZmQ2ZWIxNGI4MzI4OWFjYjkiLCJpYXQiOjE3OTYwNjkxNTcuNTMzNzgsIm5iZiI6MTc5NjA2OTE1Ny41MzM3ODUsImV4cCI6MTgyNzYwNTE1Ny41MjYxMjMsInN1YiI6IjQiLCJzY29wZXMiOlsia2VhLmRhdGFiYXNlIl19.fV7owuo2sgSaVTMwlrkVYlUUzRmxPZkgONOVIl40p4gAWlzKQ6sXVICGyV1262UHRoW7k9ZMTgzowfhQlC3ZKF0z00p9fIE93262lXXUpe7UNh2VjxXJgp0LCTedfo-QN0KAitJvjZ_C2Q24UASn6AY3Z9TIX6lsM9Di_aVzwNc9ietPkBgWbGix244dY1kFMZXOMoaRDnijAGxgVo2O4ftbrdzo1ipUrRd_sy4pt_uCJB0NbqtCJeUpukERo6rCQ18LYbtdK77vKKswvz7hGn8KL4jUEYuSPldpzeEnOfTtXFHNaWUTf-S3BsISvqnnHK7PYtYPkT1CoKY3qXHiEEyCXfGbGHfwNyuCWxEByqmObuUTNz_wUuSYvuue4sCYMqVOYJ8KKvycoaYTZaDzDQ0Yib6SbmOHHaeIDj-MSgF7Njbgx_E7ahkKYN17pB8hH66BDCzuPOQZ2dxS7ymsXjdjE-UoLfdNYJQDlUJJwstr4iB84gx0BVDQ1sUXxnk-ze8ZzRSM75CXEczFe2IJk7WGx9Pgj7YoOu5DHkRs7d3-Ex-XW_h0mpt-CGyeajAK0SWHDbxuBT-v2baPfpGoADaXpoQDrnm3GxX4uDRmsC8ROjwMNsE6WYzEqkROiltn4-dVEjuura4n-W-4j-k0LJd2-HvSDSdGfsD8OFZFf0s';
const DEFAULT_KEA_SOLICITUDES_REFRESH_TOKEN = process.env.KEA_SOLICITUDES_REFRESH_TOKEN || 'def50200bf3ebc9a952381f17cd406fa0999c43bdd7778ed9e8f20faf7cfdb434222c438b2303ead35e0f56edad9c771096e4b8cba239dd1a2d4b9d0a210e1bd4f66e30ee3b39196914061cdda62e3d87b2352258cd6182d25c14aefbe083225d6be6bf2b41d0670680649a7fb4e17537aba72c304de15dace67a67d4ab1d3b0ddc97ed6bafaaa06d3941285dda4ffa3f18e04d382d11de29c49c3dc67facfcab4333dd5bd4e0371a01b32cb8c2b4bfe7d5f04100f15c448bbe37f17ad498605f94dd57a89a5d0bebd8a05a5f2acf64e501bbedce7e4ff4194f310a7d1a4a428bbeb8273cb3194258151ff25e3858908f28405cd36d5c865313c1adbc8939967cb11407982f34bafcd27e57e3840e85603fd11cb118259105d9d8780e9a70c1e14177b5e820fd281829f54f01701a6bd1e349a973cb4ac85169deae1d55d03d572fb5b7840acfc806980da29a07b8151bab84cef2f94a09aabd3e799a9753f1678e2795dcd32b7137bec311570f80c6c3c15';

const DEFAULT_KEA_SOLICITUD_FORM_URL = process.env.KEA_SOLICITUD_FORM_URL || 'https://osd.kea.tools/api/forms/external-submissions/t3BvqfP7d4LLWehJ9hnRfVjjJDyW4zFKI8dtbKORj7DbW81IsX3BMYhzPSLi7b1T';
const DEFAULT_KEA_SOLICITUD_FORM_TOKEN = process.env.KEA_SOLICITUD_FORM_TOKEN || '3691ef2cdc409c3e0cc6998884fb87ebe59e6f9e2c53510df5602c86ff0195da';

const DEFAULT_KEA_ESTADO_MUESTRA_URL = process.env.KEA_ESTADO_MUESTRA_URL || 'https://osd.kea.tools/api/v1/databases/ESTADO_MUESTRA';
const DEFAULT_KEA_ESTADO_MUESTRA_TOKEN = process.env.KEA_ESTADO_MUESTRA_TOKEN || 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiZThmYzRmNWI0ZDk1NzdmNjZiN2IxYjA5OWVmMGNmZjQyMjIxNDFjMDc4NDQwYzViOWIwNTU0OGRjMjhmMGIxOTg0MTZlYzQ0OWYzNjczOTciLCJpYXQiOjE3OTYyMjk3NTIuNjQ0NzYsIm5iZiI6MTc5NjIyOTc1Mi42NDQ3NjMsImV4cCI6MTgyNzc2NTc1Mi42MzgyODYsInN1YiI6IjQiLCJzY29wZXMiOlsia2VhLmRhdGFiYXNlIl19.mSslijBTbICiiWcbm1SsSbd78nTW5rFlP73d3BP5QzHLzgbkXR7Px4-zEhQBNf_X88-2z0-gqUcuI8epRPOVAIYNhdlz5_UnMKeXBm9gHMdKbnbZLZyULsJJY_ldWqbBXuOzPeZpb3oHk7nr2E2RL6pNX_eLD3fZKRE1y6v9tGB4J-U8-1Bz9Y12xWV23SV9cLXJJgr3kGUyORlboAPtyAZzDAj9r7fo0p_4fM2MJXswCl_BwrvEak5w1f_M6Gz3h38nxVI7EuT5QFYfGshZ6ZLsR9NMaLYMBT7ZBh7krfLjoE6zLgHPq8DjGKbsS6ePJElG4ntTuboFuo1wCgmH4pAG8MYbG_JDT67Q8bbrxpND72fArgjQU6S-Lx4UMFkpUTx1HrpsZ7irKeDwdFG89zafY6r8Mt0CD9Dkv9YJpDOSOWnK2BkX8tNHqFRtMdtAYf7ZuyrpzHjDhKTtJob128q32sZXXy-4s1XpPgWSG3lBtdfSD0PjSYgiRSlz5GtHu53oZg9c37J91KNLI9ZFX053ccz0DA8ziFEMp2NnUWFIv8EGeDlOL1-V5Vg_O0X8FUSFSn-4j-9h7i3HGm2Hwahd9aPc9uZkZWDwkUd4RicbKPm4Q3gK0tsbjb8ZZqLIhC1CqAmJ02DDTgv8sQBIiOjOtqFcX5peZKg9xHbC39w';

const DEFAULT_ESTADO_MUESTRA_CATALOG = [
  { id: 1, NOMBRE: 'Orden creada', ORDEN: 1, NOMBRE_VISIBLE: 'Solicitud creada', VISIBLE_MV: true },
  { id: 2, NOMBRE: 'En tránsito', ORDEN: 2, NOMBRE_VISIBLE: '', VISIBLE_MV: false },
  { id: 3, NOMBRE: 'Recibida en laboratorio', ORDEN: 3, NOMBRE_VISIBLE: 'Muestra recibida', VISIBLE_MV: true },
  { id: 8, NOMBRE: 'Parcial', ORDEN: 4, NOMBRE_VISIBLE: 'Parcial', VISIBLE_MV: true },
  { id: 4, NOMBRE: 'En proceso analítico', ORDEN: 5, NOMBRE_VISIBLE: 'En análisis qPCR', VISIBLE_MV: true },
  { id: 5, NOMBRE: 'Retenida', ORDEN: 6, NOMBRE_VISIBLE: '', VISIBLE_MV: false },
  { id: 6, NOMBRE: 'Resultado emitido', ORDEN: 7, NOMBRE_VISIBLE: 'Resultado enviado', VISIBLE_MV: true },
  { id: 7, NOMBRE: 'Cancelada', ORDEN: 8, NOMBRE_VISIBLE: 'Cancelada', VISIBLE_MV: true },
];

let cachedEstadoMuestraCatalog = null;
let lastEstadoMuestraSyncTs = 0;
let agenteFichaAuthInvalidUntil = 0;
let perfilAgenteCache = null;
let perfilAgenteCacheAt = 0;
let keaRateLimitUntil = 0;
// Última lectura COMPLETA de SOLICITUD_MUESTRA (respaldo si Kea falla a mitad de la lectura)
let lastSolicitudesCompletas = null;

const DEFAULT_KEA_PROPIETARIOS_URL = process.env.KEA_PROPIETARIOS_URL || 'https://osd.kea.tools/api/v1/databases/PROPIETARIO';
const DEFAULT_KEA_PROPIETARIOS_TOKEN = process.env.KEA_PROPIETARIOS_TOKEN || 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiZWQ2YWMyZWUwYzE4Njk0ZTU3ODE5Mjc1MjhkYzQ4MzJiMjhmMWI1MjlhNzE1ZjllNjVjNTBhZTViOWQxZDM1NWViM2ZiZjk0Y2Q0MTZlOTQiLCJpYXQiOjE3OTU4MTA4OTIuNTA4NDgsIm5iZiI6MTc5NTgxMDg5Mi41MDg0ODQsImV4cCI6MTgyNzM0Njg5Mi41MDI1MjMsInN1YiI6IjQiLCJzY29wZXMiOlsia2VhLmRhdGFiYXNlIl19.G5lzfGOcxFv9nxy7NSh3v7El24jcJUzsxt14Y5LDzTptbIh9_udkwjhbtwaWOcrgMJOqSQMAvn3kAWNZBUf4qyhiRcjK2xakphuq4_JnG1H5fMqibOinWbozfH7tudyCWTK1uMfQwH0OgaJuKzIU4wSyZkU-1dqKgqSPo_jkEw1sjEL-D5MXnnfocb6qbdW61ZeRC1WG4KX4vHSFCE8kHx-j1zxWB0JHK-91AvpwbsRUWGbJcErM7nf92W0r3WAWL8gH0NgsGu_ETZ2pcmVQq44jYwFFExp2rVnPf_MFmkFzqiqOJb3MHIV5ikmAZtgWnzl27auhw0iHmfv-sDToxtxpE9tgIg3urN26LnCjU1MuBw6OuArwAsPXvQsYUAB35n1L3jQ-7OZdQYbahZTlY7xEhAkkEfZVigECkgWRTwWpYKc4H7bI5GbFz1wQnObFIhBYSA96WHmYZvoVajSPBFILSELy_jAEn2YAdmlMapetszDDmkabmkejJhC6EjpKZ7hGjtkYA4AgyBnc4H8Q8wR3GvC866OKcxQvLWygoBLOt6a-gHtGU8Kcei_cy1amfiNS1tbfywAD1Lx4ZHNfglTd2hF3DMRYoGRVXVKHaSioZCoVKnF6JFFZqrKlZyXdn2R1BaQ9MF65-BeDIFqo6K9m20CYBUQG3UkY94ll4ss';

const DEFAULT_KEA_AGENTE_FICHA_URL = process.env.KEA_AGENTE_FICHA_URL || 'https://osd.kea.tools/api/v1/databases/AGENTE_FICHA';
const DEFAULT_KEA_AGENTE_FICHA_TOKEN = process.env.KEA_AGENTE_FICHA_TOKEN || 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiMDM4ZjU3ZDNlMDQ0MDdmY2Q5MDdmYWQyNTRhZDRlMDJkOWVhZWZiZTVmZmNiZDZiZWJiOGE2MTYxZWFiYzYxZTYyYTQ2N2RlMmMwMjk5ZTgiLCJpYXQiOjE3OTYyMzE4OTQuMDA1MDk3LCJuYmYiOjE3OTYyMzE4OTQuMDA1MTAxLCJleHAiOjE4Mjc3Njc4OTMuOTk2ODMxLCJzdWIiOiI0Iiwic2NvcGVzIjpbImtlYS5kYXRhYmFzZSJdfQ.eoE2DRII-RHG2Kk_jiq_iOCmxjVPTrqm-_6Kh6pb_C6Fv-vRvsu6jnQDnbUjFPgGGBpxYJXGlP-OPo5k4dHg4G2x2mtfGddnpwQQ-n2nzujTMz8Ya0NFsZkuulh_Jn8DOzqsjp41qs_FI-a9Ny7nnGGQyxw4sNG0PbRWsVv68rcylznyn5o_znNf3h0dwF4MNBqOodZ1DX_-CGl2o2h6MA5xts4BZUYi2uuxC8fP3Ns8BIBfCK1WuqeBwrmESsQyJg7FKWkloQDpIKFeBI3v_xv7XoOfNwe0iRH3mSoOfekvTUokax6nbd2yv3p26cpLG6zhq5kitKXsTnsQjuunujp-Vz-G6JxbAiwtTZ4qAk7twTKgXYXD1Fj2WAeOhd06tivEGM4L1DSlOepc68i9XM3wTI_YQ4R1rzik9y23RXdk_jtRYGJJSe4pbKGVlydDq9zqa5P8Va7mlXomH_ydITWH0m9jGJ-SyMEAw0thc3Wsa5iqqDOG71ww4-27__SdTgY8UQL-w12cTiTO-M2skGn_rLEjvmYuKzPZJok7maiQUG_pUpM4YSqQOP4CuTM5SA8oWsFbp3WA_TspEIL-KgPB2MRDAxN3lJhTFtFErPVRIcKenSl-015gtJ31Flb8JWdi3FXoHjakxLR3goUTLne2ax0FYAjF_d-3BYE66W0';
const DEFAULT_KEA_AGENTE_FICHA_REFRESH_TOKEN = process.env.KEA_AGENTE_FICHA_REFRESH_TOKEN || 'def502007df4b45144aaeeda3a9c9112000d403bd8be525eab3e40dfd4bde6cd596da95e9c1056006fc795face279ad2f30b0886b2ec217045e75775fce3c4c6e5a5ec71b1ef3408ef06ce5fd6fa968ce741935c11ec81320668a0d6227e140ed8ae857f3d19da26d2f3511d92a755b4ab3c82c6b833d9387b55eb5306e132dbe1ebe0558a9a763ee191cacb2bd39f368d68a8245fa5d4beb38aa7ebebc9d09cc663c2b912d7cba5c71cb02911f750d3f59f58424a6058b0486a56f74a59209537fcd43832df66b8bad1db866f934ee17becf5327892896de4345ed65310326fc65e026e28cd72f48ef11876583784f34e18409616f668017dcafcd75449a7121d7168d1697cfb1819f725d41c9c4e50415dabf03a232763f1a48faa525305e8e1968a9630c8747237cbb7d8ba01ab9035e7516018bc45a7673ddbfdffdffb71760618af942416443815abe8f40db74459ac064b249a5398306e3510c84babe3faeb6874ab704c193da5027bb9c1800929fa';


/**
 * Normaliza nombres de campo para búsqueda flexible (sin tildes, minúsculas, sin espacios ni guiones)
 */
const normalizeKey = (key) => {
  return String(key || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
};

/**
 * Busca un valor en un objeto de registro de Kea usando variantes de nombre de campo
 */
const getFieldValue = (record, ...candidateKeys) => {
  if (!record || typeof record !== 'object') return undefined;

  // 1. Coincidencia exacta
  for (const key of candidateKeys) {
    if (record[key] !== undefined && record[key] !== null) {
      return record[key];
    }
  }

  // 2. Coincidencia normalizada
  const normalizedKeys = candidateKeys.map(normalizeKey);
  for (const [propKey, propVal] of Object.entries(record)) {
    if (normalizedKeys.includes(normalizeKey(propKey))) {
      return propVal;
    }
  }

  return undefined;
};

/**
 * Interpreta valores booleanos comunes en formularios (Sí/No, true/false, 1/0)
 */
const parseBoolean = (val, defaultVal = false) => {
  if (val === undefined || val === null) return defaultVal;
  if (typeof val === 'boolean') return val;
  const str = String(val).trim().toLowerCase();
  if (['si', 'sí', 'true', '1', 'yes'].includes(str)) return true;
  if (['no', 'false', '0'].includes(str)) return false;
  return defaultVal;
};

/**
 * Normaliza un texto a slug en minúsculas sin tildes ni caracteres especiales para selects/radios de Kea Forms
 */
const toKeaSlug = (val) => String(val || '')
  .trim()
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '');

/**
 * Consulta registros puntuales en Kea Tools usando filtros de query (ej. NIT__eq=...)
 */
const fetchKeaRecordsByQuery = async (baseUrl, token, queryString) => {
  if (!baseUrl || !token || !queryString) return [];
  try {
    const cleanBase = baseUrl.replace(/\/$/, '');
    const res = await fetch(`${cleanBase}/records?${queryString}`, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.data) ? json.data : [];
  } catch (_) {
    return [];
  }
};

/**
 * Busca en SOLICITUD_MUESTRA el registro recién creado por el flujo de Kea para leer su CODIGO real.
 * Primero por el código que envió el portal; si el flujo asignó otro, por el paciente y la hora de creación.
 * El flujo puede tardar unos segundos en escribir el registro, por eso reintenta.
 */
export const findCreatedSolicitudInKea = async (codigo, pacienteCodigo, sentAtMs, { attempts = 3, delayMs = 1500 } = {}) => {
  const baseUrl = DEFAULT_KEA_SOLICITUDES_URL;
  const token = DEFAULT_KEA_SOLICITUDES_TOKEN;
  if (!baseUrl || !token) return null;
  const cleanCode = String(codigo || '').trim();
  const cleanPatient = String(pacienteCodigo || '').trim();
  for (let attempt = 1; attempt <= attempts; attempt++) {
    if (cleanCode) {
      const exact = await fetchKeaRecordsByQuery(baseUrl, token, `CODIGO__eq=${encodeURIComponent(cleanCode)}`);
      const hit = exact.find((r) => String(r?.CODIGO || '').trim() === cleanCode);
      if (hit) return hit;
    }
    if (cleanPatient) {
      const byPatient = await fetchKeaRecordsByQuery(baseUrl, token, `PACIENTE__eq=${encodeURIComponent(cleanPatient)}&sort=-FECHA_CREACION&limit=20`);
      // Solo solicitudes de ese paciente creadas a partir del envío (con margen por diferencia de relojes)
      const recent = byPatient
        .filter((r) => String(r?.PACIENTE || '').trim() === cleanPatient && r?.CODIGO)
        .map((r) => ({ r, t: Date.parse(r.FECHA_CREACION || '') }))
        .filter(({ t }) => Number.isFinite(t) && t >= sentAtMs - 2 * 60 * 1000 && t <= sentAtMs + 10 * 60 * 1000)
        .sort((a, b) => Math.abs(a.t - sentAtMs) - Math.abs(b.t - sentAtMs));
      if (recent.length) return recent[0].r;
    }
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return null;
};

/**
 * Mapea un registro devuelto por Kea Tools al formato estándar de Paciente del Portal Veterinario
 */
export const mapKeaRecordToPatient = (record, index = 0, ownersMap = null) => {
  const rawId = getFieldValue(record, 'CODIGO_PACIENTE', 'Código del paciente', 'codigo_paciente', 'codigoDelPaciente', 'id', 'codigo');
  const patientId = rawId
    ? (String(rawId).startsWith('PAC-') ? String(rawId) : `PAC-${String(rawId)}`)
    : `PAC-KEA-${index + 1}`;

  const fullName = String(getFieldValue(record, 'NOMBRE', 'Nombre', 'nombre_paciente', 'nombre') || 'Paciente sin nombre').trim();
  const nameParts = fullName.split(' ');
  const firstName = nameParts[0] || 'Paciente';
  const lastName = nameParts.slice(1).join(' ') || '';

  const rawSpecies = String(getFieldValue(record, 'ESPECIE', 'Especie', 'especie') || 'Canino').trim();
  const otherSpecies = String(getFieldValue(record, 'ESPECIE_OTRO', 'Otra especie', 'otra_especie') || '').trim();
  const species = rawSpecies.toLowerCase().includes('otro') && otherSpecies ? otherSpecies : rawSpecies;

  const breed = String(getFieldValue(record, 'RAZA', 'Raza', 'raza') || 'Mestizo').trim();
  const rawSex = String(getFieldValue(record, 'SEXO', 'Sexo', 'sexo') || 'No especificado').trim();
  const sex = rawSex.toLowerCase().startsWith('h') ? 'Hembra' : (rawSex.toLowerCase().startsWith('m') ? 'Macho' : rawSex);

  const rawWeight = getFieldValue(record, 'PESO_KG', 'Peso', 'peso', 'PESO');
  const weight = rawWeight !== undefined && rawWeight !== null && rawWeight !== '' ? `${rawWeight} kg` : 'Sin registrar';

  const rawBirthDate = getFieldValue(record, 'FECHA_NACIMIENTO', 'Fecha de nacimiento', 'fecha_nacimiento');
  const birthDate = rawBirthDate ? String(rawBirthDate).split('T')[0] : '';

  const rawAge = getFieldValue(record, 'EDAD', 'Edad', 'edad');
  let age = 'No especificada';
  if (birthDate) {
    age = calculateAgeFromBirthDate(birthDate);
  } else if (rawAge !== undefined && rawAge !== null && rawAge !== '') {
    age = typeof rawAge === 'number' ? `${rawAge} ${rawAge === 1 ? 'año' : 'años'}` : String(rawAge);
  }

  const rawVetParsed = String(getFieldValue(record, 'VETERINARIO', 'VETERINARIO_ACTUAL', 'Veterinario actual', 'Veterinario', 'veterinario_actual', 'veterinario') || '').trim();
  const rawVet = realVetName(rawVetParsed);
  const rawVeterinariaNit = String(getFieldValue(record, 'VETERINARIA', 'Veterinaria', 'veterinaria', 'nit') || '#nit-1').trim();
  
  // Resolución de Propietario / Tutor desde la base PROPIETARIO
  const rawOwner = getFieldValue(record, 'PROPIETARIO', 'Propietario', 'propietario', 'tutor');
  const ownerCodeOrVal = rawOwner !== undefined && rawOwner !== null && rawOwner !== '' ? String(rawOwner).trim() : '';

  let matchedOwner = null;
  if (ownersMap && ownerCodeOrVal) {
    matchedOwner =
      ownersMap.get(ownerCodeOrVal) ||
      ownersMap.get(ownerCodeOrVal.toLowerCase()) ||
      ownersMap.get(String(ownerCodeOrVal).replace(/[^0-9]/g, '')) ||
      ownersMap.get(`PROP-${ownerCodeOrVal}`);
  }

  const ownerParts = ownerCodeOrVal.split(' ');
  const realFirstName = matchedOwner?.NOMBRE || ownerParts[0] || (ownerCodeOrVal || 'Tutor no registrado');
  const realLastName = matchedOwner?.APELLIDOS || ownerParts.slice(1).join(' ') || '';
  const realFullName = matchedOwner
    ? `${matchedOwner.NOMBRE || ''} ${matchedOwner.APELLIDOS || ''}`.trim()
    : ((ownerCodeOrVal.startsWith('PROP-') || /^\d+$/.test(ownerCodeOrVal))
        ? (ownerParts[0] ? `Tutor (${ownerCodeOrVal})` : 'Tutor no registrado')
        : (ownerCodeOrVal || 'Tutor no registrado'));
  const realPhone = matchedOwner?.TELEFONO || '+57 300 000 0000';
  const realEmail = matchedOwner?.CORREO || 'tutor@ejemplo.com';
  const realCity = matchedOwner?.CIUDAD || matchedOwner?.MUNICIPIO || 'Bogotá';
  const realDept = matchedOwner?.DEPARTAMENTO || 'Bogotá D.C.';
  const realAddress = matchedOwner?.DIRECCION || '';
  const realDocType = matchedOwner?.TIPO_DOCUMENTO_IDENTIDAD || 'CC';
  const realDocNum = matchedOwner?.NUMERO_DOCUMENTO || '';
  const realStratum = matchedOwner?.ESTRATO || 3;
  const realVetPlus = Boolean(matchedOwner?.VETPLUS);
  const realVetPlusCode = matchedOwner?.CODIGO_VETPLUS || '';

  const microchip = String(getFieldValue(record, 'MICROCHIP', 'Microchip', 'microchip') || 'Sin microchip').trim();

  const isSterilized = parseBoolean(getFieldValue(record, 'ESTERILIZADO', 'Esterilizado', 'esterilizado'));
  const isAsymptomatic = parseBoolean(getFieldValue(record, 'ASINTOMATICO', 'Asintomático', 'asintomatico', 'asintomático'));
  const rawSymptoms = getFieldValue(record, 'SINTOMAS', 'Síntomas', 'sintomas') || '';
  const bodyCondition = String(getFieldValue(record, 'CONDICION_CORPORAL', 'Condición corporal', 'condicion_corporal') || '3/5').trim();

  const hasAllergiesRaw = parseBoolean(getFieldValue(record, 'ALERGIAS', 'Alergias conocidas', 'alergias_conocidas'));
  const allergiesRaw = String(getFieldValue(record, 'ALERGIAS_CUAL', '¿Cuáles alergias?', 'cuales_alergias', 'alergias') || '').trim();
  const isNegativeAllergy = !allergiesRaw || [
    'sin alergias', 'sin alergias conocidas', 'ninguna', 'ninguna conocida', 
    'ninguna reportada', 'no', 'no reporta', 'no presenta', 'n/a', 'negativo'
  ].includes(allergiesRaw.toLowerCase()) || allergiesRaw.toLowerCase().startsWith('sin ') || allergiesRaw.toLowerCase().startsWith('no ');
  const hasAllergies = (hasAllergiesRaw || !isNegativeAllergy) && !isNegativeAllergy && allergiesRaw !== '';
  const allergies = hasAllergies ? allergiesRaw : '';

  const recentTravel = parseBoolean(getFieldValue(record, 'VIAJE_EXTERIOR', 'Ha viajado al exterior', 'viajado_exterior'), null);
  const lastVisitedCountry = String(getFieldValue(record, 'ULTIMO_PAIS_VISITADO', 'último pais visitado', 'ultimo_pais_visitado', 'pais_visitado') || '').trim();

  const status = String(getFieldValue(record, 'ESTADO', 'Estado del registro', 'estado_registro', 'status') || 'activo').toLowerCase().trim();
  const clinicalStatus = String(getFieldValue(record, 'ESTADO_CLINICO', 'Estado clinico', 'estado_clinico', 'clinicalStatus') || (isAsymptomatic ? 'Asintomático' : 'Estable')).trim();

  // Asignar avatar visual según especie
  let avatar = '🐾';
  const spLower = species.toLowerCase();
  if (spLower.includes('canin') || spLower.includes('perr') || breed.toLowerCase().includes('labrador')) avatar = '🐕';
  else if (spLower.includes('felin') || spLower.includes('gat')) avatar = '🐱';
  else if (spLower.includes('equin') || spLower.includes('caball')) avatar = '🐴';
  else if (spLower.includes('ave') || spLower.includes('loro')) avatar = '🦜';
  else if (spLower.includes('conejo')) avatar = '🐰';

  registrarUbicacionPacienteKea(record, patientId, matchedOwner);

  return {
    id: patientId,
    keaRecordId: record.id || null,
    name: firstName,
    lastName: lastName,
    fullName: `${firstName} ${lastName}`.trim(),
    avatar,
    species,
    otherSpecies,
    breed,
    sex,
    birthDate,
    age,
    weight,
    clinicNit: String(rawVeterinariaNit || '').replace(/[^0-9]/g, '').trim(),
    nit: String(rawVeterinariaNit || '').replace(/[^0-9]/g, '').trim(),
    clinicId: rawVeterinariaNit ? `kea-vet-${String(rawVeterinariaNit).replace(/[^0-9]/g, '').trim()}` : null,
    sedeId: 'sede-principal-80',
    sedeNombre: 'Sede Principal - Calle 80',
    codigoSedeNit: rawVeterinariaNit.startsWith('#') ? rawVeterinariaNit : `#nit-${rawVeterinariaNit}`,
    microchip: microchip || 'Sin microchip',
    owner: {
      name: realFullName,
      firstName: realFirstName,
      lastName: realLastName,
      phone: realPhone,
      email: realEmail,
      city: realCity,
      department: realDept,
      address: realAddress,
      documentType: realDocType,
      documentNumber: realDocNum,
      stratum: realStratum,
      hasVetPlus: realVetPlus,
      vetPlusCode: realVetPlusCode,
      code: matchedOwner?.CODIGO || ownerCodeOrVal,
    },
    riskFactors: {
      habitat: '',
      recentTravel,
      lastVisitedCountry: lastVisitedCountry || 'Ninguno',
      livesWithOtherAnimals: null,
      ruralAccess: false,
    },
    medicalAdmission: {
      isAsymptomatic,
      symptoms: Array.isArray(rawSymptoms) ? rawSymptoms : (rawSymptoms ? [rawSymptoms] : []),
      bodyCondition: bodyCondition || '3/5',
      generalCondition: clinicalStatus || 'Estable',
      physicalFindings: `Condición corporal ${bodyCondition || '3/5'}, ${clinicalStatus || 'Estable'}.`,
    },
    status: status || 'activo',
    isSterilized,
    hasAllergies,
    allergies: hasAllergies ? allergies : '',
    attendingVet: rawVet || 'Dr. Asignado',
    lastVisit: new Date().toLocaleDateString('es-CO'),
    source: 'Kea Tools DB',
  };
};

// Ubicación de cada paciente tal como está en Kea (sin valores por defecto). Solo la usa el panel de
// administración (resultados por ciudad): se guarda aparte del paciente para que no llegue al portal
// del veterinario ni altere owner/riskFactors (árbol de decisión qPCR).
const ubicacionPacientesKea = new Map();

const registrarUbicacionPacienteKea = (record, patientId, matchedOwner) => {
  const ubicacion = {
    // Residencia del paciente = la del propietario. MUNICIPIO es el dato más consistente con DEPARTAMENTO.
    ciudadTutor: String(matchedOwner?.MUNICIPIO || matchedOwner?.CIUDAD || '').trim(),
    departamentoTutor: String(matchedOwner?.DEPARTAMENTO || '').trim(),
    rescateCostero: parseBoolean(getFieldValue(record, 'RESCATE_COSTERO', 'rescate_costero'), false),
  };
  if (patientId) ubicacionPacientesKea.set(`id:${patientId}`, ubicacion);
  if (record?.id) ubicacionPacientesKea.set(`kea:${record.id}`, ubicacion);
};

/** Ubicación en Kea de un paciente del portal (o null si aún no se ha sincronizado) */
export const getUbicacionPacienteKea = (patient) => (patient
  ? (ubicacionPacientesKea.get(`kea:${patient.keaRecordId}`) || ubicacionPacientesKea.get(`id:${patient.id}`) || null)
  : null);

// Lectura paginada de tablas completas: Kea limita las peticiones por minuto ("Too Many Attempts"),
// así que se hace una pausa entre páginas y, si responde 429, se espera y se reintenta.
const KEA_PAGE_PAUSE_MS = 700;
const KEA_MAX_RETRIES = 4;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const toRecordsUrl = (url) => {
  const clean = String(url || '').replace(/\/$/, '');
  return clean.includes('/records') ? clean : `${clean}/records`;
};

async function fetchKeaPageWithRetry(baseUrl, token, limit, offset, tableName) {
  const recordsUrl = toRecordsUrl(baseUrl);
  const sep = recordsUrl.includes('?') ? '&' : '?';
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(`${recordsUrl}${sep}limit=${limit}&offset=${offset}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    });
    const data = await response.json().catch(() => ({}));
    const throttled = response.status === 429 || /too many attempts/i.test(String(data?.message || ''));
    if (throttled && attempt < KEA_MAX_RETRIES) {
      const retryAfter = Number(response.headers.get('retry-after'));
      const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 15000 * (attempt + 1);
      console.warn(`[Kea DB] ${tableName}: límite de peticiones de Kea, reintento en ${Math.round(waitMs / 1000)} s (página offset ${offset}).`);
      await sleep(waitMs);
      continue;
    }
    if (!response.ok || data?.status === 'error') {
      const err = new Error(data?.message || `Error HTTP ${response.status} de Kea Tools ${tableName}`);
      err.status = response.status;
      err.code = data?.code || `HTTP_${response.status}`;
      err.details = data;
      throw err;
    }
    return data;
  }
}

const KEA_PAGE_SIZE = 100; // Kea entrega como máximo 100 filas por página aunque se pida más

/**
 * Lee TODAS las filas de una tabla de Kea, página por página, hasta llegar al total.
 * Si una página falla (después de reintentar), lanza el error: nunca devuelve una lista a medias.
 */
export async function fetchAllKeaRecords(baseUrl, token, tableName, { maxPages = 2000 } = {}) {
  if (!token) throw new Error(`No hay token configurado para la tabla ${tableName} de Kea.`);
  const rows = [];
  let total = null;
  for (let page = 0; page < maxPages; page += 1) {
    if (page > 0) await sleep(KEA_PAGE_PAUSE_MS);
    const data = await fetchKeaPageWithRetry(baseUrl, token, KEA_PAGE_SIZE, page * KEA_PAGE_SIZE, tableName);
    const pageRows = Array.isArray(data) ? data : (data.data || data.records || data.rows || []);
    if (Number.isFinite(Number(data?.meta?.total))) total = Number(data.meta.total);
    rows.push(...pageRows);
    if (pageRows.length < KEA_PAGE_SIZE || (total !== null && rows.length >= total)) break;
  }
  if (total !== null && rows.length < total) {
    console.warn(`[Kea DB ${tableName}] Se leyeron ${rows.length} de ${total} filas (se alcanzó el máximo de páginas).`);
  }
  return rows;
}

/** Columna TIPO de VETERINARIA → tipo de cliente del portal: clinica | laboratorio_aliado | independiente */
export function keaTipoCliente(tipo, isIndependiente = false) {
  const t = String(tipo || '').trim().toLowerCase().replace(/\s+/g, '_');
  if (t === 'laboratorio_aliado' || t.startsWith('laboratorio')) return 'laboratorio_aliado';
  if (isIndependiente || t === 'independiente') return 'independiente';
  return 'clinica';
}

/**
 * Mapea un registro de la tabla VETERINARIA de Kea Tools al formato estándar de Clínica / Médico del Portal
 */
export const mapKeaRecordToClinic = (record, index = 0) => {
  const nit = String(record.NIT || '').trim();
  const nombre = String(record.NOMBRE || 'Clínica Veterinaria').trim();
  const isIndependiente = record.TIPO === 'independiente' || nombre.toLowerCase().startsWith('dr');
  const type = isIndependiente ? 'independiente' : 'veterinaria';
  const obs = String(record.OBSERVACIONES || record.observaciones || '').trim();
  const pwdMatch = obs.match(/\[PWD:([^\]]+)\]/i);
  const contrasenaFromObs = pwdMatch ? pwdMatch[1].trim() : '';

  const contrasena = String(
    // La etiqueta [PWD:] de OBSERVACIONES es la que actualizan todos los cambios de contraseña
    contrasenaFromObs ||
    record.contrasena ||
    record.CONTRASENA ||
    record.password ||
    record.PASSWORD ||
    record.pin ||
    record.PIN ||
    record.CLAVE ||
    record.clave ||
    ''
  ).trim();

  return {
    id: `kea-vet-${record.id || index + 1}`,
    keaRecordId: record.id || null,
    type,
    // Clasificación de Kea (columna TIPO). Un laboratorio aliado funciona como una veterinaria
    // (empresa con NIT), por eso `type` sigue siendo 'veterinaria' y el tipo propio va aquí.
    tipoCliente: keaTipoCliente(record.TIPO, isIndependiente),
    esIndependiente: isIndependiente,
    nit: nit,
    cedula: nit,
    contrasena: contrasena,
    password: contrasena,
    nombreVeterinaria: !isIndependiente ? nombre : '',
    nombreMedico: isIndependiente ? nombre : '',
    directorMedico: {
      nombre: record.NOMBRE_DIRECTOR || (isIndependiente ? nombre : 'Director Médico'),
      telefono: record.TELEFONO_DIRECTOR || record.TELEFONO || '',
    },
    administrativa: {
      nombreResponsable: record.RESP_ADMIN_NOMBRE || 'Responsable Administrativo',
      telefonoPagos: record.TELEFONO || '',
    },
    recoleccion: {
      departamento: 'Colombia',
      ciudad: record.CIUDAD || 'Bogotá',
      direccionFisica: record.DIRECCION || '',
      detallesAdicionales: '',
      indicacionesRuta: 'Donde el repartidor recogerá las muestras',
    },
    // Columnas con valor en Kea: la sincronización solo sobrescribe los datos locales que vienen de estas columnas
    keaColumns: Object.keys(record).filter((k) => record[k] !== null && record[k] !== undefined && String(record[k]).trim() !== ''),
    correos: {
      facturacion: (record.CORREO_FACTURACION || record.EMAIL || '').toLowerCase(),
      resultados: (record.EMAIL || record.CORREO_FACTURACION || '').toLowerCase(),
    },
    documentos: {
      rutNumero: nit,
      rutArchivo: 'RUT_KeaTools.pdf',
    },
    capacitacionOSD: record.CAPACITADO_OSD || 'No',
    capacitacionQpcr: record.CAPACITACION_QPCR || '',
    cantidadVeterinarios: record.NUM_VETERINARIOS || '',
    cuentaConEspecialistas: record.TIENE_ESPECIALISTAS || 'No',
    especialidad: record.ESPECIALIDAD || '',
    especialistas: record.ESPECIALIDAD ? record.ESPECIALIDAD.split(',').map(s => s.trim()) : [],
    frecuenciaPcrMensual: record.FRECUENCIA_PCR_MENSUAL || '',
    medioConocisteOSD: record.MEDIO_CONOCIO_OSD || '',
    observaciones: record.OBSERVACIONES || '',
    estado: record.ESTADO || 'activo',
    estadoCartera: record.ESTADO_CARTERA || 'Habilitado',
    tipoPago: record.TIPO_PAGO || 'contado',
    sedes: [
      {
        id: `sede-kea-${record.id || 1}`,
        nombreSede: `${nombre} - Sede Principal`,
        esPrincipal: true,
        consecutivoNit: 1,
        codigoSedeNit: `#nit-1`,
        departamento: 'Colombia',
        ciudad: record.CIUDAD || 'Bogotá',
        direccionFisica: record.DIRECCION || 'Dirección principal',
        telefonoContacto: record.TELEFONO || '',
        responsableSede: record.NOMBRE_DIRECTOR || nombre,
      }
    ],
    veterinariosAsociados: [],
    source: 'Kea Tools DB',
  };
};

/**
 * Convierte la ficha de una veterinaria del portal en las columnas de la tabla VETERINARIA de Kea
 * (las mismas que usa el registro de clientes). El NIT no se incluye: es la llave de relación con
 * médicos, pacientes y solicitudes.
 */
export const clinicToKeaVeterinariaFields = (clinic = {}) => {
  const isIndep = clinic.type === 'independiente';
  const str = (v) => (v === undefined || v === null ? undefined : String(v).trim());
  return {
    NOMBRE: str(isIndep ? clinic.nombreMedico : clinic.nombreVeterinaria) || undefined,
    EMAIL: str(clinic.correos?.resultados)?.toLowerCase(),
    CORREO_FACTURACION: str(clinic.correos?.facturacion)?.toLowerCase(),
    TELEFONO: str(clinic.administrativa?.telefonoPagos),
    RESP_ADMIN_NOMBRE: str(clinic.administrativa?.nombreResponsable),
    NOMBRE_DIRECTOR: isIndep ? undefined : str(clinic.directorMedico?.nombre),
    TELEFONO_DIRECTOR: isIndep ? undefined : str(clinic.directorMedico?.telefono),
    CIUDAD: str(clinic.recoleccion?.ciudad) || undefined,
    DIRECCION: str(clinic.recoleccion?.direccionFisica),
  };
};

/**
 * Integra un registro de Kea (ya mapeado) sobre la ficha local sin perder los datos que Kea no tiene
 * (sedes, médicos, detalles de recolección, documentos, controles del administrador...).
 * Solo las columnas con valor en Kea reemplazan el dato local correspondiente.
 */
export const mergeKeaClinicIntoLocal = (local, kc) => {
  if (!local) return kc;
  const cols = new Set(Array.isArray(kc.keaColumns) ? kc.keaColumns : []);
  const has = (c) => cols.has(c);
  const isIndep = (local.type || kc.type) === 'independiente';
  const keaName = kc.nombreVeterinaria || kc.nombreMedico;

  const merged = {
    ...local,
    keaRecordId: kc.keaRecordId || local.keaRecordId,
    keaColumns: kc.keaColumns,
    type: local.type || kc.type,
    source: local.source || kc.source,
    directorMedico: { ...(local.directorMedico || {}) },
    administrativa: { ...(local.administrativa || {}) },
    recoleccion: { ...(local.recoleccion || {}) },
    correos: { ...(local.correos || {}) },
  };

  if (has('NOMBRE') && keaName) {
    if (isIndep) merged.nombreMedico = keaName; else merged.nombreVeterinaria = keaName;
  }
  // La clasificación de Kea (TIPO) manda; un independiente del portal sigue siendo independiente
  merged.tipoCliente = merged.type === 'independiente'
    ? 'independiente'
    : (kc.tipoCliente === 'laboratorio_aliado' ? 'laboratorio_aliado' : 'clinica');
  if (has('EMAIL')) merged.correos.resultados = kc.correos.resultados;
  if (has('CORREO_FACTURACION')) merged.correos.facturacion = kc.correos.facturacion;
  if (!merged.correos.facturacion && kc.correos?.facturacion) merged.correos.facturacion = kc.correos.facturacion;
  if (!merged.correos.resultados && kc.correos?.resultados) merged.correos.resultados = kc.correos.resultados;
  if (has('TELEFONO')) merged.administrativa.telefonoPagos = kc.administrativa.telefonoPagos;
  if (has('RESP_ADMIN_NOMBRE')) merged.administrativa.nombreResponsable = kc.administrativa.nombreResponsable;
  if (has('NOMBRE_DIRECTOR')) merged.directorMedico.nombre = kc.directorMedico.nombre;
  if (has('TELEFONO_DIRECTOR')) merged.directorMedico.telefono = kc.directorMedico.telefono;
  if (has('CIUDAD')) merged.recoleccion.ciudad = kc.recoleccion.ciudad;
  if (has('DIRECCION')) merged.recoleccion.direccionFisica = kc.recoleccion.direccionFisica;
  if (has('ESTADO')) merged.estado = kc.estado;
  if (has('ESTADO_CARTERA')) merged.estadoCartera = kc.estadoCartera;
  if (has('TIPO_PAGO')) merged.tipoPago = kc.tipoPago;
  if (has('OBSERVACIONES')) merged.observaciones = kc.observaciones;

  const pass = kc.contrasena || local.contrasena || local.password || '';
  merged.contrasena = pass;
  merged.password = pass;

  // Campos de caracterización: Kea manda cuando tiene valor; si no, se conserva lo local
  const optional = {
    CAPACITADO_OSD: 'capacitacionOSD',
    CAPACITACION_QPCR: 'capacitacionQpcr',
    NUM_VETERINARIOS: 'cantidadVeterinarios',
    TIENE_ESPECIALISTAS: 'cuentaConEspecialistas',
    FRECUENCIA_PCR_MENSUAL: 'frecuenciaPcrMensual',
    MEDIO_CONOCIO_OSD: 'medioConocisteOSD',
  };
  for (const [col, field] of Object.entries(optional)) {
    if (has(col)) merged[field] = kc[field];
    else if (merged[field] === undefined) merged[field] = kc[field];
  }
  if (has('ESPECIALIDAD')) {
    merged.especialidad = kc.especialidad;
    merged.especialistas = kc.especialistas;
  }

  if (!Array.isArray(merged.sedes) || merged.sedes.length === 0) merged.sedes = kc.sedes;
  if (!Array.isArray(merged.veterinariosAsociados)) merged.veterinariosAsociados = [];
  return merged;
};

export const KNOWN_KEA_CITIES = [
  'Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Bucaramanga',
  'Cartagena', 'Pereira', 'Manizales', 'Armenia', 'Pasto',
  'Cúcuta', 'Ibagué', 'Villavicencio', 'Montería', 'Santa Marta',
  'Neiva', 'Popayán', 'Valledupar', 'Tunja', 'Sincelejo',
  'Riohacha', 'Florencia', 'Yopal', 'Quibdó', 'Chía', 'Zipaquirá',
  'Sabaneta', 'Bello', 'Itagüí', 'Envigado', 'Rionegro', 'Girón',
  'Piedecuesta', 'Floridablanca', 'Palmira', 'Soacha', 'Facatativá',
  'Bojacá', 'Caldas', 'Cajicá', 'Pitalito', 'Supía', 'Carmen de Viboral',
  'Pamplona', 'Segovia'
];

/** Devuelve la ciudad con la ortografía usada en Kea si es conocida; si no, el nombre limpio tal cual. */
export const matchKeaCity = (cityName) => {
  const raw = String(cityName || '').trim();
  if (!raw) return '';
  const strip = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const clean = strip(raw);
  const exact = KNOWN_KEA_CITIES.find((c) => strip(c) === clean);
  if (exact) return exact;
  if (/^bogota\b/.test(clean)) return 'Bogotá';
  return raw;
};

export const normalizeCityForKea = (cityName) => {
  if (!cityName) return 'Bogotá';
  const clean = String(cityName)
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const found = KNOWN_KEA_CITIES.find((c) => {
    const cClean = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return cClean === clean || clean.startsWith(cClean) || clean.includes(cClean);
  });

  return found || 'Bogotá';
};

/**
 * Mapea un registro de la tabla VETERINARIO de Kea Tools al formato estándar de Profesional Asociado
 */
export const mapKeaRecordToVeterinarian = (record, index = 0) => {
  const keaId = record.id || index + 1;
  const nombre = String(record.NOMBRE || record.nombre || 'Médico Veterinario').trim();
  const tarjetaProfesional = String(record.TARJETA_PROFESIONAL || record.tarjetaProfesional || '').trim();
  const cedula = String(record.NIT_CEDULA || record.cedula || '').trim();
  const clinicaNit = String(record.VETERINARIA || record.veterinaria || '').trim();
  const sede = String(record.SEDE || record.sede || 'Sede Principal').trim();
  const email = String(record.EMAIL || record.email || record.CORREO_FACTURACION || '').trim();
  const telefono = String(record.TELEFONO || record.telefono || '').trim();
  const ciudad = String(record.CIUDAD || record.ciudad || '').trim();
  const especialidad = String(record.ESPECIALIDAD || record.especialidad || 'Medicina General').trim();
  const estado = String(record.ESTADO || record.estado || 'activo').toLowerCase();
  const obs = String(record.OBSERVACIONES || record.observaciones || '').trim();
  const pwdMatch = obs.match(/\[PWD:([^\]]+)\]/i);
  const contrasenaFromObs = pwdMatch ? pwdMatch[1].trim() : '';

  const clinicNitMatch = obs.match(/\[(?:CLINIC_NIT|NIT):([^\]]+)\]/i);
  const resolvedClinicNit = clinicaNit || (clinicNitMatch ? clinicNitMatch[1].trim() : '');

  const contrasena = String(
    // La etiqueta [PWD:] de OBSERVACIONES es la que actualizan todos los cambios de contraseña
    contrasenaFromObs ||
    record.contrasena ||
    record.CONTRASENA ||
    record.password ||
    record.PASSWORD ||
    record.pin ||
    record.PIN ||
    record.CLAVE ||
    record.clave ||
    ''
  ).trim();

  return {
    id: `kea-mv-${keaId}`,
    keaId: keaId,
    nombre,
    tarjetaProfesional,
    cedula,
    contrasena,
    password: contrasena,
    observaciones: obs,
    veterinariaNit: resolvedClinicNit,
    sedeId: 'sede-principal',
    sedeNombre: sede || 'Sede Principal',
    email,
    telefono,
    ciudad,
    especialidad,
    estado: estado === 'inactivo' ? 'inactivo' : (estado === 'bloqueado' ? 'bloqueado' : 'activo'),
    // Registrado como asociado y aún sin permisos asignados por la veterinaria (etiqueta en OBSERVACIONES)
    accesoPendiente: /\[PENDIENTE\]/i.test(obs),
    rol: 'veterinario_planta',
    rolNombre: 'Veterinario de Planta',
    esDirector: false,
    fechaVinculacion: record.FECHA_REGISTRO || new Date().toISOString().slice(0, 10),
  };
};

/**
 * Normaliza cadenas de texto para comparaciones sin acentos ni mayúsculas
 */
const normalizeText = (text) => {
  if (!text) return '';
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
};

/**
 * Selecciona el registro de precio aplicable de LISTA_PRECIOS para un perfil de PERFIL
 */
export const resolveListaPrecioForProfile = (profileRecord, priceRecords = []) => {
  if (!profileRecord || !Array.isArray(priceRecords) || priceRecords.length === 0) return null;

  const rawIdPerfil = String(profileRecord.ID_PERFIL || profileRecord.id_perfil || '').trim().toUpperCase();
  const nombrePlataforma = normalizeText(profileRecord.NOMBRE_PLATAFORMA || profileRecord.NOMBRE_PLATAFORMA_PROPUESTO || '');
  const nombreBase = normalizeText(profileRecord.NOMBRE || profileRecord.NOMBRE_CESAR || '');
  const todayIso = new Date().toISOString().split('T')[0];

  const candidates = priceRecords.filter((pr) => {
    if (!pr || typeof pr !== 'object') return false;
    const st = String(pr.ESTADO || 'activo').toLowerCase().trim();
    if (st === 'inactivo') return false;

    const vigenteDesde = pr.VIGENTE_DESDE ? String(pr.VIGENTE_DESDE).split('T')[0] : '';
    const vigenteHasta = pr.VIGENTE_HASTA ? String(pr.VIGENTE_HASTA).split('T')[0] : '';
    if (vigenteDesde && vigenteDesde > todayIso) return false;
    if (vigenteHasta && vigenteHasta < todayIso) return false;

    const prId = String(pr.ID_PERFIL || '').trim().toUpperCase();
    const prNombre = normalizeText(pr.NOMBRE_PERFIL || '');

    if (rawIdPerfil && prId && prId === rawIdPerfil) return true;
    if (nombrePlataforma && prNombre && prNombre === nombrePlataforma) return true;
    if (nombreBase && prNombre && prNombre === nombreBase) return true;
    return false;
  });

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const aPrice = parseInt(String(a.PRECIO_IVA_INCLUIDO ?? '').replace(/[^0-9]/g, ''), 10) || 0;
    const bPrice = parseInt(String(b.PRECIO_IVA_INCLUIDO ?? '').replace(/[^0-9]/g, ''), 10) || 0;
    if ((bPrice > 0) !== (aPrice > 0)) return bPrice > 0 ? 1 : -1;

    const aActive = String(a.ESTADO || '').toLowerCase().trim() === 'activo';
    const bActive = String(b.ESTADO || '').toLowerCase().trim() === 'activo';
    if (bActive !== aActive) return bActive ? 1 : -1;

    const aGen = !a.SEGMENTO_CLIENTE || String(a.SEGMENTO_CLIENTE).toLowerCase().trim() === 'general';
    const bGen = !b.SEGMENTO_CLIENTE || String(b.SEGMENTO_CLIENTE).toLowerCase().trim() === 'general';
    if (bGen !== aGen) return bGen ? 1 : -1;

    const aPlat = String(a.UBICACION || '').toLowerCase().trim() === 'plataforma';
    const bPlat = String(b.UBICACION || '').toLowerCase().trim() === 'plataforma';
    if (bPlat !== aPlat) return bPlat ? 1 : -1;

    return String(b.VIGENTE_DESDE || '').localeCompare(String(a.VIGENTE_DESDE || ''));
  });

  return candidates[0];
};

/**
 * Mapea un registro de la tabla PERFIL de Kea Tools al formato canónico de Perfil qPCR
 * Integra la estructura biomédica oficial (agentes, matrices, hallazgos, precios LISTA_PRECIOS, cultivos)
 */
export const mapKeaRecordToQpcrProfile = (record, canonicalMaster = QPCR_PROFILES_MASTER, listaPrecioRecord = null) => {
  if (!record || typeof record !== 'object') return null;

  const rawIdPerfil = String(record.ID_PERFIL || record.id_perfil || '').trim();
  const nombreCesar = String(record.NOMBRE || record.NOMBRE_CESAR || record.nombre_cesar || '').trim();
  const nombrePropuesto = String(
    record.NOMBRE_PLATAFORMA ||
    record.NOMBRE_PLATAFORMA_PROPUESTO ||
    record.nombre_plataforma ||
    record.nombre_propuesto ||
    record.NOMBRE ||
    ''
  ).trim();
  const rawId = record.id;

  // Extraer número de perfil (p. ej. PPL-001 -> 1)
  let profileNum = null;
  const numMatch = rawIdPerfil.match(/(\d+)/);
  if (numMatch) {
    profileNum = parseInt(numMatch[1], 10);
  } else if (typeof rawId === 'number') {
    profileNum = rawId;
  }

  const targetCode = profileNum ? `P${profileNum}` : '';

  // Buscar coincidencia en canonicalMaster
  const canonical = (canonicalMaster || []).find((p) => {
    if (targetCode && p.code && p.code.toUpperCase() === targetCode.toUpperCase()) return true;
    if (nombrePropuesto && normalizeText(p.title) === normalizeText(nombrePropuesto)) return true;
    if (nombreCesar && normalizeText(p.title) === normalizeText(nombreCesar)) return true;
    if (nombreCesar && p.nombreCesar && normalizeText(p.nombreCesar) === normalizeText(nombreCesar)) return true;
    if (rawIdPerfil && p.id && normalizeText(p.id).includes(normalizeText(rawIdPerfil))) return true;
    return false;
  });

  const rawListaPriceStr = String(listaPrecioRecord?.PRECIO_IVA_INCLUIDO ?? '').replace(/[^0-9]/g, '');
  const parsedListaPrice = rawListaPriceStr ? parseInt(rawListaPriceStr, 10) : NaN;
  const hasListaPrice = !isNaN(parsedListaPrice) && parsedListaPrice >= 0;

  const rawPerfilPriceStr = String(record.PRECIO_IVA_INCLUIDO_2026 ?? '').replace(/[^0-9]/g, '');
  const parsedPerfilPrice = rawPerfilPriceStr ? parseInt(rawPerfilPriceStr, 10) : NaN;

  const effectivePrice = hasListaPrice
    ? parsedListaPrice
    : (!isNaN(parsedPerfilPrice) && parsedPerfilPrice > 0)
    ? parsedPerfilPrice
    : (canonical?.basePrice ?? canonical?.price ?? 0);

  const priceFormatted = (hasListaPrice || effectivePrice > 0)
    ? `$${effectivePrice.toLocaleString('es-CO')}`
    : (canonical?.priceFormatted || 'Por cotizar');

  const listaPrecioMeta = listaPrecioRecord ? {
    idPrecio: listaPrecioRecord.ID_PRECIO || null,
    precioListaEstado: listaPrecioRecord.ESTADO || '',
    segmentoCliente: listaPrecioRecord.SEGMENTO_CLIENTE || 'general',
    vigenteDesde: listaPrecioRecord.VIGENTE_DESDE || '',
    vigenteHasta: listaPrecioRecord.VIGENTE_HASTA || '',
    precioFuente: hasListaPrice ? 'LISTA_PRECIOS' : 'CATALOGO_BASE',
  } : {};

  const species = String(record.ESPECIE || canonical?.species || 'Felinos y Caninos').trim();
  const ecoEpidemiology = String(record.ECO_EPIDEMIOLOGIA || canonical?.ecoEpidemiology || '').trim();
  const labFindings = String(record.HALLAZGOS_LABORATORIO || canonical?.labFindings || '').trim();
  const matrix = String(record.MATRIZ_MUESTRA || canonical?.matrix || '').trim();
  const cultivoAsociado = String(record.CULTIVO_ASOCIADO || canonical?.cultivoAsociado || '').trim();
  const nAgentes = parseInt(record.N_AGENTES, 10) || canonical?.agents?.length || 0;

  const targetTitle = nombrePropuesto || canonical?.nombrePlataformaPropuesto || canonical?.title || nombreCesar || `Perfil qPCR ${targetCode}`;

  if (canonical) {
    return {
      ...canonical,
      ...listaPrecioMeta,
      keaRecordId: record.id || null,
      idPerfil: rawIdPerfil || canonical.code,
      title: targetTitle,
      name: targetTitle,
      nombreCesar: nombreCesar || canonical.nombreCesar || canonical.title,
      nombrePlataformaPropuesto: nombrePropuesto || canonical.nombrePlataformaPropuesto || canonical.code,
      linea: record.LINEA || 'qPCR',
      ubicacion: record.UBICACION || 'plataforma',
      species: (species && species !== 'Por definir') ? species : canonical.species,
      ecoEpidemiology: ecoEpidemiology || canonical.ecoEpidemiology,
      labFindings: labFindings || canonical.labFindings,
      matrix: matrix || canonical.matrix,
      sampleSummary: matrix || canonical.sampleSummary,
      basePrice: effectivePrice,
      price: effectivePrice,
      priceFormatted,
      cultivoAsociado: cultivoAsociado || canonical.cultivoAsociado,
      nAgentes: nAgentes || canonical.agents.length,
      origen: record.ORIGEN || `César – amplio espectro (${canonical.code})`,
      estadoRevision: record.ESTADO_REVISION || 'Sujeto a cambios de Dirección Científica',
      estado: record.ESTADO || 'activo',
    };
  }

  return {
    ...listaPrecioMeta,
    id: nombrePropuesto ? nombrePropuesto.toLowerCase().replace(/[^a-z0-9]+/g, '-') : `p-${record.id || profileNum}`,
    code: targetCode || `P${record.id || 'X'}`,
    title: targetTitle,
    name: targetTitle,
    nombreCesar: nombreCesar || targetTitle,
    nombrePlataformaPropuesto: nombrePropuesto || targetTitle,
    species: (species && species !== 'Por definir') ? species : 'Felinos y Caninos',
    type: record.LINEA || 'Panel qPCR',
    basePrice: effectivePrice,
    price: effectivePrice,
    priceFormatted,
    discount: false,
    ecoEpidemiology,
    labFindings,
    matrix,
    sampleSummary: matrix,
    samples: [
      { name: matrix || 'Muestra biológica', desc: 'Recipiente o tubo estéril refrigerado' }
    ],
    syndromes: ['Hemotrópico/Sistémico', 'Infeccioso viral'],
    cultivoAsociado,
    agentesIncluidosTexto: `${nAgentes} agentes infecciosos`,
    agents: [],
    nAgentes,
    keaRecordId: record.id || null,
    idPerfil: rawIdPerfil,
    ubicacion: record.UBICACION || 'plataforma',
    origen: record.ORIGEN || '',
    estadoRevision: record.ESTADO_REVISION || '',
    estado: record.ESTADO || 'activo',
    description: `Perfil molecular qPCR: ${nombreCesar || nombrePropuesto}.`
  };
};

export const AGENT_PROFILE_MAP = {
  'APL-001': ['P10', 'P11'],
  'APL-002': ['P1', 'P6', 'P8', 'P10', 'P11', 'P13', 'P14', 'P17'],
  'APL-003': ['P1', 'P6', 'P8', 'P10', 'P11', 'P13', 'P14', 'P17'],
  'APL-004': ['P1', 'P6', 'P7', 'P8', 'P9', 'P10', 'P11', 'P13', 'P14', 'P17'],
  'APL-005': ['P8', 'P17'],
  'APL-006': ['P12'],
  'APL-007': ['P9', 'P14', 'P15'],
  'APL-008': ['P9', 'P14'],
  'APL-009': ['P4', 'P13'],
  'APL-010': ['P5', 'P7', 'P14', 'P15', 'P17'],
  'APL-011': ['P8', 'P17'],
  'APL-012': ['P1', 'P6', 'P8', 'P10', 'P11', 'P13', 'P17'],
  'APL-013': ['P1', 'P6', 'P8', 'P10', 'P11', 'P13', 'P14', 'P17'],
  'APL-014': ['P2', 'P3'],
  'APL-015': ['P4', 'P5'],
  'APL-016': ['P4', 'P5'],
  'APL-017': ['P1', 'P6', 'P8', 'P10', 'P13', 'P14', 'P17'],
  'APL-018': ['P9', 'P14', 'P15'],
  'APL-019': ['P11', 'P12'],
  'APL-020': ['P16'],
  'APL-021': ['P10', 'P12', 'P13'],
  'APL-022': ['P1', 'P6', 'P7', 'P8', 'P9', 'P10', 'P11', 'P13', 'P14', 'P17'],
  'APL-023': ['P8', 'P12'],
  'APL-024': ['P4', 'P8', 'P13'],
  'APL-025': ['P4', 'P5'],
  'APL-026': ['P1', 'P6', 'P8', 'P13', 'P14', 'P17'],
  'APL-027': ['P4', 'P5'],
  'APL-028': ['P1', 'P6', 'P7', 'P8', 'P11', 'P13', 'P14', 'P17'],
  'APL-029': ['P4', 'P5', 'P12'],
  'APL-030': ['P4', 'P8', 'P11', 'P13'],
  'APL-031': ['P6', 'P7', 'P14', 'P15', 'P17'],
  'APL-032': ['P6', 'P7', 'P14', 'P15', 'P17'],
  'APL-033': ['P5', 'P9', 'P14', 'P15', 'P17'],
  'APL-034': ['P1']
};

export const AGENT_METADATA_EXTENDED = {
  'APL-001': {
    group: 'VIRAL',
    subgroup: 'Adenoviridae',
    targetOrgans: 'Hígado (hepatocitos), endotelio vascular, endotelio corneal, tracto respiratorio superior y túbulos renales.',
    transmission: 'Contacto directo con saliva, heces, orina o secreciones respiratorias de animales infectados; fómites.',
    vectors: ['fomites', 'contacto directo', 'orina'],
    symptomsDescription: 'CAV-1 (Hepatitis Infecciosa Canina): fiebre alta, dolor abdominal, hepatomegalia, edema corneal ("ojo azul"), diátesis hemorrágica. CAV-2: tos traqueobronquial (complejo tos de las perreras).',
    labDescription: 'Leucopenia marcada inicial seguida de leucocitosis; elevación extrema de ALT, AST y FA; hiperbilirrubinemia, prolongación de tiempos de coagulación y proteinuria.'
  },
  'APL-002': {
    group: 'RICKETTSIALES',
    subgroup: 'Anaplasmataceae',
    targetOrgans: 'Plaquetas (A. platys) o neutrófilos/leucocitos (A. phagocytophilum), bazo, endotelio vascular.',
    transmission: 'Picadura de garrapatas Rhipicephalus sanguineus (A. platys) e Ixodes spp. (A. phagocytophilum).',
    vectors: ['garrapata', 'rhipicephalus', 'ixodes'],
    symptomsDescription: 'Fiebre, decaimiento, anorexia, cojera / poliartritis, linfadenomegalia, palidez de mucosas y sangrados espontáneos (epistaxis, petequias).',
    labDescription: 'Trombocitopenia cíclica severa o profunda, anemia no regenerativa moderada, hipoalbuminemia e hiperglobulinemia.'
  },
  'APL-003': {
    group: 'APICOMPLEXOS',
    subgroup: 'Piroplasmida',
    targetOrgans: 'Eritrocitos (glóbulos rojos), bazo, riñones, hígado.',
    transmission: 'Garrapatas Rhipicephalus sanguineus (B. vogeli), Dermacentor (B. canis); transfusiones sanguíneas.',
    vectors: ['garrapata', 'rhipicephalus', 'dermacentor', 'transfusion'],
    symptomsDescription: 'Fiebre, letargia profunda, palidez intensa de mucosas, ictericia franca, esplenomegalia, orina oscura / hemoglobinuria.',
    labDescription: 'Anemia hemolítica marcada (regenerativa o no regenerativa hiperaguda), trombocitopenia severa, hiperbilirrubinemia y hemoglobinuria.'
  },
  'APL-004': {
    group: 'BARTONELLA',
    subgroup: 'Bartonellaceae',
    targetOrgans: 'Células endoteliales vasculares, válvulas cardíacas (aórtica/mitral), eritrocitos.',
    transmission: 'Pulgas (Ctenocephalides felis), garrapatas, arañazo de gato.',
    vectors: ['pulga', 'garrapata', 'arañazo'],
    symptomsDescription: 'Endocarditis bacteriana vegetativa con soplo cardíaco de novo, fiebre persistente / FOD, poliartritis, uveítis y letargia.',
    labDescription: 'Trombocitopenia en ~50% de casos, anemia no regenerativa, leucocitosis neutrofílica y monocitosis.'
  },
  'APL-005': {
    group: 'ESPIROQUETAS',
    subgroup: 'Spirochaetaceae',
    targetOrgans: 'Articulaciones (membrana sinovial), riñones, SNC y tejido conectivo.',
    transmission: 'Garrapatas duras del complejo Ixodes (Ixodes ricinus, Ixodes scapularis).',
    vectors: ['garrapata', 'ixodes'],
    symptomsDescription: 'Enfermedad de Lyme: cojera intermitente migratoria, inflamación articular dolorosa, fiebre, letargia y nefritis de Lyme.',
    labDescription: 'Trombocitopenia, proteinuria glomerular severa con UPC elevado, azotemia progresiva en nefritis de Lyme.'
  },
  'APL-006': {
    group: 'BRUCELLA',
    subgroup: 'Brucellaceae',
    targetOrgans: 'Tracto reproductivo (útero, placenta, epidídimo, próstata), discos intervertebrales (discoespóndilosis), ojos.',
    transmission: 'Fluidos genitales, semen, secreciones vaginales, fetos abortados, orina; transmisión venérea u oronasal.',
    vectors: ['semen', 'fluidos genitales', 'orina', 'aborto'],
    symptomsDescription: 'Abortos en el último tercio de gestación, orquitis, epididimitis, prostatitis, infertilidad, dolor lumbar por discoespondilitis, uveítis.',
    labDescription: 'Hipoalbuminemia, hiperglobulinemia policlonal, anemia normocítica normocrómica y piuria en sedimento.'
  },
  'APL-007': {
    group: 'VIRAL',
    subgroup: 'Caliciviridae',
    targetOrgans: 'Epitelio lingual, paladar duro, fosas nasales, membrana sinovial articular y alvéolos pulmonares.',
    transmission: 'Secreciones oculares, nasales y salivares por contacto directo o aerosoles a corta distancia; fómites.',
    vectors: ['saliva', 'aerosoles', 'fomites', 'secrecion nasal'],
    symptomsDescription: 'Úlceras linguales y orales dolorosas, sialorrea profusa, secreción nasal y ocular, estomatitis crónica y cojera transitoria por sinovitis.',
    labDescription: 'Leucocitosis neutrofílica en infecciones secundarias bacterianas; anemia de enfermedad crónica en estomatitis severa.'
  },
  'APL-008': {
    group: 'CHLAMYDIA',
    subgroup: 'Chlamydiaceae',
    targetOrgans: 'Epitelio conjuntival ocular y mucosa nasofaríngea.',
    transmission: 'Contacto directo con exudados oculares y nasales de gatos infectados.',
    vectors: ['contacto directo', 'secrecion ocular'],
    symptomsDescription: 'Conjuntivitis severa unilateral que progresa a bilateral, quemosis conjuntival marcada (edema conjuntival enrojecido), blefaroespasmo y secreción mucopurulenta.',
    labDescription: 'Citología conjuntival con inclusiones intracitoplasmáticas basófilas en epitelio; leucograma habitualmente normal.'
  },
  'APL-009': {
    group: 'VIRAL',
    subgroup: 'Coronaviridae',
    targetOrgans: 'Enterocitos del tercio superior de las vellosidades intestinales (intestino delgado).',
    transmission: 'Vía fecal-oral mediante heces o agua/alimentos contaminados.',
    vectors: ['fecal-oral', 'heces', 'fomites'],
    symptomsDescription: 'Enteritis catarral leve a moderada, diarrea líquida amarillenta/verdosa, vómitos esporádicos, anorexia y deshidratación (cuadros graves en coinfección con Parvovirus).',
    labDescription: 'Habitualmente hemograma normal; leve deshidratación con hemoconcentración o desequilibrio electrolítico.'
  },
  'APL-010': {
    group: 'VIRAL',
    subgroup: 'Coronaviridae',
    targetOrgans: 'Macrófagos / monocitos, endotelio vascular sistémico, peritoneo, pleura, meninges y ojos.',
    transmission: 'Transmisión fecal-oral del coronavirus entérico felino (FECV) con mutación intra-hospedero a biotipo PIF (FIPV).',
    vectors: ['heces', 'fecal-oral', 'mutacion viral'],
    symptomsDescription: 'PIF húmedo (efusivo): ascitis no dolorosa, efusión pleural con disnea, fiebre refractaria a antibióticos. PIF seco: granulomas orgánicos, signos neurológicos, uveítis anterior.',
    labDescription: 'Líquido de efusión amarillo cetrino denso y viscoso (alto contenido de proteínas >3.5 g/dL, Rivalta positivo); hiperglobulinemia masiva con relación A/G < 0.6, linfopenia y anemia arregenerativa.'
  },
  'APL-011': {
    group: 'HONGOS',
    subgroup: 'Tremellaceae (Levaduras capsuladas)',
    targetOrgans: 'Cavidad nasal (cornetes y senos), SNC (meninges y cerebro), ojos (retina/úvea), piel y tejido celular subcutáneo.',
    transmission: 'Inhalación de basidiosporas en polvo ambiental contaminado con heces de palomas / aves o material vegetal (eucalipto). Sin vector artrópodo.',
    vectors: ['heces de aves', 'inhalacion', 'palomas', 'arboles'],
    symptomsDescription: 'Deformidad del puente nasal, rinitis crónica con estornudos y descarga nasal mucopurulenta/sanguinolenta, nódulos cutáneos ulcerados ("en botón"), ceguera súbita, coriorretinitis y ataxia/convulsiones.',
    labDescription: 'LCR con pleocitosis mononuclear/neutrofílica y proteínas elevadas; frotis/citología con levaduras esféricas gemantes rodeadas de halo capsular claro con tinción negativa.'
  },
  'APL-012': {
    group: 'NEMÁTODOS',
    subgroup: 'Filariidae (Onchocercidae)',
    targetOrgans: 'Arterias pulmonares, ventrículo derecho, vena cava caudal (D. immitis); tejido subcutáneo y conjuntival (D. repens, D. striata, B. pahangi).',
    transmission: 'Picadura de mosquitos Culicidae hematófagos infectados (Culex, Aedes, Anopheles).',
    vectors: ['mosquito', 'aedes', 'culex', 'anopheles'],
    symptomsDescription: 'Cardiopulmonar (D. immitis): tos crónica, disnea, intolerancia al esfuerzo, síncopes, ascitis y síndrome de vena cava. Subcutánea (D. repens, D. striata): nódulos cutáneos indurados pruriginosos.',
    labDescription: 'Eosinofilia y basofilia periféricas marcadas, anemia normocítica normocrómica, microfilariemia en concentrado de Knott y proteinuria por glomerulonefritis inmunomediada.'
  },
  'APL-013': {
    group: 'RICKETTSIALES',
    subgroup: 'Anaplasmataceae',
    targetOrgans: 'Monocitos y macrófagos tisulares (E. canis), granulocitos (E. ewingii), médula ósea, bazo, endotelio.',
    transmission: 'Picadura de garrapatas Rhipicephalus sanguineus (garrapata marrón del perro).',
    vectors: ['garrapata', 'rhipicephalus'],
    symptomsDescription: 'Fiebre alta, petequias / equimosis, epistaxis profusa, letargo, linfadenomegalia, esplenomegalia, uveítis y palidez de mucosas.',
    labDescription: 'Trombocitopenia severa profunda (<50.000/μL), pancitopenia en fase crónica por hipoplasia medular, hipergammaglobulinemia monoclonal o policlonal y proteinuria.'
  },
  'APL-014': {
    group: 'RESISTENCIA ANTIMICROBIANA',
    subgroup: 'Genes bacterianos tet(A), tet(B), tet(M)',
    targetOrgans: 'Microbioma bacteriano sistémico y patógenos bacterianos oportunistas / hemotrópicos.',
    transmission: 'Transferencia horizontal de genes vía plásmidos, transposones o integrones en poblaciones bacterianas.',
    vectors: ['transferencia genetica bacteriana'],
    symptomsDescription: 'Fallo terapéutico o recaída clínica tras el uso de doxiciclina / oxitetraciclina en infecciones bacterianas crónicas.',
    labDescription: 'Persistencia de carga bacteriana en qPCR o recuentos bacterianos inalterados post-tratamiento antibiótico empírico.'
  },
  'APL-015': {
    group: 'PROTOZOOS ENTÉRICOS',
    subgroup: 'Diplomonadida',
    targetOrgans: 'Duodeno y yeyuno (ribete en cepillo de enterocitos).',
    transmission: 'Ingestión de quistes infectantes en agua contaminada, coprofagia o alimentos crudos.',
    vectors: ['agua contaminada', 'quistes fecales', 'coprofagia'],
    symptomsDescription: 'Diarrea de intestino delgado pastosa, fétida, con esteatorrea (grasa) y aspecto brillante; pérdida de peso, dolor abdominal y flatulencias.',
    labDescription: 'Habitualmente hemograma sin alteraciones específicas; síndrome de malabsorción con hipoalbuminemia en casos crónicos; quistes/trofozoítos en flotación de sulfato de zinc.'
  },
  'APL-016': {
    group: 'BACTERIAS ENTÉRICAS',
    subgroup: 'Campylobacterales / Helicobacteraceae',
    targetOrgans: 'Mucosa gástrica (antro y cuerpo gástrico), glándulas fúndicas y canalículos parietales.',
    transmission: 'Vía oral-oral o fecal-oral mediante saliva, vómitos o alimentos compartidos.',
    vectors: ['saliva', 'vomitos', 'fecal-oral'],
    symptomsDescription: 'Gastritis crónica, vómitos recurrentes de contenido bilioso o alimenticio, náuseas, hiporexia, dolor epigástrico y eructos.',
    labDescription: 'Anemia no regenerativa leve por sangrado gástrico microvascular; hipoalbuminemia leve en casos ulcerativos severos.'
  },
  'APL-017': {
    group: 'HEPATOZOON',
    subgroup: 'Hepatozoidae',
    targetOrgans: 'Músculo esquelético, médula ósea, hígado, bazo y endotelio.',
    transmission: 'Ingestión activa de la garrapata completa Rhipicephalus sanguineus (H. canis) o Amblyomma ovale (H. americanum). ¡No por picadura!',
    vectors: ['ingestion de garrapata', 'rhipicephalus', 'amblyomma'],
    symptomsDescription: 'Fiebre persistente, emaciación progresiva, dolor osteomuscular severo, dificultad motora para levantarse, hiperestesia espinal y secreción ocular purulenta.',
    labDescription: 'Leucocitosis neutrofílica extrema patognomónica (frecuentemente >50.000 - 100.000/μL), anemia arregenerativa, fosfatasa alcalina elevada y gamontes elipsoides en neutrófilos.'
  },
  'APL-018': {
    group: 'VIRAL',
    subgroup: 'Herpesviridae (Herpesvirus felino / canino)',
    targetOrgans: 'Epitelio corneal, conjuntival, epitelio respiratorio superior y ganglio trigémino (latencia neural).',
    transmission: 'Contacto directo con secreciones oculonasales; reactivación por estrés o inmunosupresión.',
    vectors: ['secreciones oronasales', 'contacto directo', 'estres'],
    symptomsDescription: 'Rinotraqueítis felina / ocular: úlceras corneales dendríticas patognomónicas, queratitis, blefarospasmo, estornudos paroxísticos y rinitis severa.',
    labDescription: 'Citología con cuerpos de inclusión intranucleares eosinófilos en células epiteliales; leucograma con neutrofilia en sobreinfección bacteriana.'
  },
  'APL-019': {
    group: 'VIRAL',
    subgroup: 'Herpesviridae (Herpesvirus canino tipo 1)',
    targetOrgans: 'Cachorros neonatos (riñones, pulmones, hígado, encéfalo) y tracto genital en adultos.',
    transmission: 'Transmisión transplacentaria, durante el parto por canal vaginal, o contacto oronasal con secreciones.',
    vectors: ['canal de parto', 'secrecion genital', 'fomites'],
    symptomsDescription: 'Muerte neonatal fulminante ("síndrome hemorrágico del cachorro"), hipotermia, llanto continuo, dolor abdominal agudo; en adultos lesiones vesiculares genitales y abortos.',
    labDescription: 'Trombocitopenia severa neonatal, petequias corticales renales multifocales características en necropsia e hiperbilirrubinemia.'
  },
  'APL-020': {
    group: 'HONGOS',
    subgroup: 'Micosis oportunistas y profundas',
    targetOrgans: 'Piel, tejido subcutáneo, nódulos linfáticos, senos paranasales, pulmón y hueso.',
    transmission: 'Inoculación traumática (arañazos, espinas) o inhalación de esporas fúngicas ambientales.',
    vectors: ['espinas', 'arañazos', 'suelo', 'inhalacion'],
    symptomsDescription: 'Lesiones dérmicas ulceradas nodulares piogranulomatosas que no responden a antibióticos estándar, rinitis micótica destructiva o osteomielitis.',
    labDescription: 'Hiperglobulinemia marcada, anemia de enfermedad crónica; citología/histopatología con hifas o levaduras; secuenciación genética de ITS / 18S.'
  },
  'APL-021': {
    group: 'LEPTOSPIRA',
    subgroup: 'Leptospiraceae',
    targetOrgans: 'Túbulos renales proximales, endotelio vascular sistémico, hepatocitos (espacio de Disse) y tracto uveal.',
    transmission: 'Contacto directo de mucosas o piel erosionada con agua estancada, orina de roedores / reservorios o lodo contaminado.',
    vectors: ['agua estancada', 'roedor', 'orina', 'inundaciones'],
    symptomsDescription: 'Fiebre, fallo renal agudo (oliguria/anuria, dolor lumbar), ictericia franca hepática, diátesis hemorrágica, vómitos y hemorragia pulmonar (SPHS).',
    labDescription: 'Azotemia renal severa (BUN y creatinina elevados), trombocitopenia marcada, glucosuria normoglucémica, proteinuria, hiperbilirrubinemia y tiempos de coagulación prolongados.'
  },
  'APL-022': {
    group: 'HAEMOPLASMAS',
    subgroup: 'Mycoplasmataceae (M. haemocanis, M. haemofelis, etc.)',
    targetOrgans: 'Membrana plasmática de los eritrocitos (glóbulos rojos), bazo.',
    transmission: 'Pulgas (Ctenocephalides felis), garrapatas, arañazos y mordeduras entre animales; transfusiones.',
    vectors: ['pulga', 'garrapata', 'mordedura', 'arañazo'],
    symptomsDescription: 'Anemia Infecciosa Felina / Hemoplasmosis canina: debilidad intensa, palidez cérea de mucosas, fiebre recurrente, ictericia hemolítica, pérdida de peso y taquicardia.',
    labDescription: 'Anemia hemolítica extravascular regenerativa severa con policromasia y reticulocitosis, trombocitopenia en fase aguda, bilirrubina elevada y cuerpos esferoidales sobre membrana eritrocitaria.'
  },
  'APL-023': {
    group: 'APICOMPLEXOS',
    subgroup: 'Sarcocystidae',
    targetOrgans: 'Músculo esquelético, médula espinal (raíces nerviosas lumbosacras), encéfalo y miocardio.',
    transmission: 'Vía transplacentaria congénita (madre a cachorro) o ingestión de tejidos / placentas con quistes.',
    vectors: ['transplacentario', 'tejidos crudos', 'placenta'],
    symptomsDescription: 'Paresia y rigidez progresiva de miembros posteriores con hiperextensión rígida permanente patognomónica en cachorros, ataxia, dificultad para deglutir y atrofia muscular.',
    labDescription: 'Creatina quinasa (CK) y AST marcadamente elevadas por daño muscular necrosante; pleocitosis mixta en LCR.'
  },
  'APL-024': {
    group: 'PARVOVIRUS',
    subgroup: 'Parvoviridae (CPV-2a, 2b, 2c)',
    targetOrgans: 'Criptas de Lieberkühn intestinales, médula ósea (mieloblastos), ganglios linfáticos mesentéricos y bazo.',
    transmission: 'Fecal-oral mediante heces de cachorros infectados o fómites resistentes en el ambiente.',
    vectors: ['heces', 'fomites', 'fecal-oral'],
    symptomsDescription: 'Vómitos incontrolables, diarrea sanguinolenta fétida ("olor a parvovirus"), deshidratación hiperaguda, shock hipovolémico y sepsis por translocación bacteriana.',
    labDescription: 'Leucopenia y panleucopenia extrema (<2.000/μL), linfopenia y neutropenia profunda; hipoproteinemia marcada con hipoalbuminemia y desequilibrio electrolítico severo.'
  },
  'APL-025': {
    group: 'PROTOZOOS ENTÉRICOS',
    subgroup: 'Trichomonadida',
    targetOrgans: 'Ciego y colon proximal / distal.',
    transmission: 'Vía fecal-oral por contacto estrecho o coprofagia en criaderos o albergues.',
    vectors: ['fecal-oral', 'coprofagia'],
    symptomsDescription: 'Diarrea de intestino grueso persistente o intermitente con moco abundante, tenesmo fecal y hematofagia (gotas de sangre fresca); sin afectación del estado general.',
    labDescription: 'Hemograma habitualmente normal; ausencia de leucopenia; trofozoítos móviles en examen directo fresco de heces.'
  },
  'APL-026': {
    group: 'RICKETTSIALES',
    subgroup: 'Rickettsiaceae (R. rickettsii, R. parkeri)',
    targetOrgans: 'Endotelio vascular de capilares y vénulas en todos los órganos (cerebro, riñón, piel, pulmón).',
    transmission: 'Picadura de garrapatas Rhipicephalus sanguineus, Amblyomma patinoi o Dermacentor.',
    vectors: ['garrapata', 'rhipicephalus', 'amblyomma'],
    symptomsDescription: 'Fiebre de las Montañas Rocosas: fiebre abrupta elevada, edema de extremidades y escroto/vulva, petequias mucosas, dolor articular, tos y necrosis focal cutánea.',
    labDescription: 'Trombocitopenia moderada a severa, hipoalbuminemia por fuga vascular endotelial, anemia no regenerativa y proteinuria.'
  },
  'APL-027': {
    group: 'BACTERIAS ENTÉRICAS',
    subgroup: 'Enterobacteriaceae (S. enterica)',
    targetOrgans: 'Mucosa intestinal (íleon y colon), macrófagos mesentéricos, hígado y bazo.',
    transmission: 'Consumo de dietas BARF / carne cruda contaminada, agua infectada o transmisión fecal-oral.',
    vectors: ['carne cruda', 'dieta barf', 'fecal-oral'],
    symptomsDescription: 'Gastroenteritis aguda severa con fiebre, diarrea mucosanguinolenta, dolor abdominal cólico, septicemia bacteriana y endotoxemia.',
    labDescription: 'Leucocitosis con desviación a la izquierda marcada, o neutropenia en septicemia por endotoxinas; hipoalbuminemia.'
  },
  'APL-028': {
    group: 'APICOMPLEXOS',
    subgroup: 'Sarcocystidae',
    targetOrgans: 'Células nucleadas sistémicas: SNC, retina / tracto uveal, pulmón, músculo esquelético y corazón.',
    transmission: 'Consumo de carne cruda con quistes tisulares, ooquistes esporulados de heces felinas en agua/suelo, transplacentaria.',
    vectors: ['carne cruda', 'heces felinas', 'agua contaminada'],
    symptomsDescription: 'Fiebre, disnea por neumonía intersticial, uveítis anterior y coriorretinitis, signos neurológicos (convulsiones, ataxia, paresia) y miositis dolorosa.',
    labDescription: 'Anemia no regenerativa, elevación de ALT, AST, creatina quinasa (CK), pleocitosis mononuclear en LCR.'
  },
  'APL-029': {
    group: 'PROTOZOOS ENTÉRICOS',
    subgroup: 'Trichomonadida (T. foetus / Trichomonas)',
    targetOrgans: 'Colon felino / tracto reproductivo canino.',
    transmission: 'Fecal-oral en gatos (albergues/criaderos) o venérea en caninos.',
    vectors: ['fecal-oral', 'areneros compartidos', 'venereo'],
    symptomsDescription: 'Colitis crónica rebelde con diarrea fétida en "pastas de dientes", moco, sangre fresca, ano irritado/eritematoso y tenesmo fecal crónico.',
    labDescription: 'Hemograma normal; resistente a metronidazol (responde selectivamente a ronidazol); qPCR es el diagnóstico de elección.'
  },
  'APL-030': {
    group: 'MORBILLIVIRUS',
    subgroup: 'Paramyxoviridae (Virus del Moquillo Canino)',
    targetOrgans: 'Epitelio respiratorio, digestivo, cutáneo y oligodendrocitos / astrocitos del sistema nervioso central.',
    transmission: 'Aerosoles y secreciones respiratorias a corta distancia; contacto directo con orina o exudados.',
    vectors: ['aerosoles', 'secrecion respiratoria', 'orina'],
    symptomsDescription: 'Fase inicial respiratoria/digestiva: descarga oculonasal purulenta, tos, neumonía, vómitos, hiperqueratosis de almohadillas plantares y trufa. Fase neurológica: mioclonías rítmicas patognomónicas ("tics"), convulsiones de mandíbula ("chewing gum fits"), paresia.',
    labDescription: 'Linfopenia severa y prolongada, trombocitopenia en fase aguda; pleocitosis y bandas oligoclonales en LCR.'
  },
  'APL-031': {
    group: 'RETROVIRUS',
    subgroup: 'Lentivirus (Virus de la Inmunodeficiencia Felina)',
    targetOrgans: 'Linfocitos T CD4+, linfocitos T CD8+, monocitos/macrófagos y médula ósea.',
    transmission: 'Mordeduras profundas (saliva rica en viriones), peleas entre gatos machos en exteriores; raramente vertical.',
    vectors: ['mordedura', 'peleas territoriales', 'saliva'],
    symptomsDescription: 'Complejo estomatitis-gingivitis crónica severa, infecciones bacterianas y fúngicas oportunistas recurrentes, pérdida progresiva de peso, linfadenopatía y neoplasias (linfoma).',
    labDescription: 'Inversión de la relación CD4/CD8, neutropenia y leucopenia crónica, anemia no regenerativa y trombocitopenia progresiva.'
  },
  'APL-032': {
    group: 'RETROVIRUS',
    subgroup: 'Gammaretrovirus (Virus de la Leucemia Felina)',
    targetOrgans: 'Células progenitoras de la médula ósea, células epiteliales de glándulas salivales y tejido linfoide.',
    transmission: 'Contacto amistoso prolongado ("enfermedad de los gatos que se quieren"): acicalamiento mutuo, comederos compartidos, saliva, orina, leche materna o transplacentaria.',
    vectors: ['acicalamiento', 'saliva', 'comederos compartidos', 'leche materna'],
    symptomsDescription: 'Linfoma / leucemia linfoide, anemia arregenerativa severa profunda, síndrome de panleucopenia-like, glomerulonefritis por inmunocomplejos y abortos recurrentes.',
    labDescription: 'Anemia macrocítica no regenerativa marcada con VCM aumentado sin reticulocitosis, citopenias refractarias en médula ósea; provirus detectable por qPCR.'
  },
  'APL-033': {
    group: 'PARVOVIRUS',
    subgroup: 'Parvoviridae (Parvovirus felino)',
    targetOrgans: 'Células en rápida división mitótica: médula ósea, tejido linfoide (bazo, timo, ganglios) y criptas intestinales.',
    transmission: 'Vía fecal-oral mediante heces contaminadas o fómites; altamente persistente en el medio ambiente.',
    vectors: ['heces', 'fomites', 'areneros'],
    symptomsDescription: 'Fiebre alta súbita, depresión extrema, anorexia, vómitos biliosos incoercibles, diarrea hemorrágica acuosa, deshidratación fulminante e hipoplasia cerebelar en gatitos infectados en útero (ataxia cerebelosa).',
    labDescription: 'Panleucopenia crítica severa (<1.000/μL), linfopenia y neutropenia absoluta; hipoalbuminemia y desequilibrio electrolítico.'
  },
  'APL-034': {
    group: 'RICKETTSIALES',
    subgroup: 'Anaplasmataceae (Endosimbionte de filarias)',
    targetOrgans: 'Hipotrofo intracelular obligado de hipodermis, ovarios y canal reproductivo de Dirofilaria immitis.',
    transmission: 'Bacterias transmitidas verticalmente en las larvas microfilarias a través de mosquitos Culicidae vectores de Dirofilaria.',
    vectors: ['mosquito', 'dirofilaria immitis'],
    symptomsDescription: 'Inflamación vascular y endotelitis pulmonar exacerbada tras la muerte espontánea o inducida por fármacos de las filarias adultas.',
    labDescription: 'Eosinofilia reactiva y proteinuria por inmunocomplejos antígeno de superficie de Wolbachia (WSP).'
  }
};

/**
 * Mapea un registro de la base de datos ZZ_PLAT_AGENTE de Kea Tools al formato estándar de la plataforma
 */
export const mapKeaRecordToAgent = (record, canonicalMaster = QPCR_PROFILES_MASTER) => {
  const rawId = String(record.ID_AGENTE || record.id || '').trim();
  const aplId = rawId.startsWith('APL-') ? rawId : `APL-${String(record.id || 1).padStart(3, '0')}`;
  const nombre = String(record.NOMBRE || '').trim();
  const tipoMuestra = String(record.TIPO_MUESTRA || 'Sangre EDTA').trim();
  const estado = String(record.ESTADO || 'activo').toLowerCase();

  const pCodes = AGENT_PROFILE_MAP[aplId] || [];
  const profiles = pCodes.map((pc) => {
    const foundProf = (canonicalMaster || []).find((p) => p.code === pc);
    return {
      code: pc,
      title: foundProf?.title || foundProf?.nombrePlataformaPropuesto || pc,
      species: foundProf?.species || 'Felinos y Caninos',
      id: foundProf?.id || pc.toLowerCase()
    };
  });

  const hasCanino = profiles.some((p) => p.species.toLowerCase().includes('canin'));
  const hasFelino = profiles.some((p) => p.species.toLowerCase().includes('felin'));
  let species = ['Canino', 'Felino'];
  if (hasCanino && !hasFelino) species = ['Canino'];
  else if (hasFelino && !hasCanino) species = ['Felino'];

  const meta = AGENT_METADATA_EXTENDED[aplId] || {};

  return {
    id: aplId,
    idAgente: aplId,
    keaRecordId: record.id || null,
    name: nombre,
    sampleType: tipoMuestra,
    tipoMuestra: tipoMuestra,
    matrix: tipoMuestra,
    diagnosticMethods: tipoMuestra,
    estado,
    group: meta.group || 'Infeccioso',
    subgroup: meta.subgroup || '',
    species,
    profiles,
    profileCodes: pCodes,
    profilesCount: profiles.length,
    targetOrgans: meta.targetOrgans || 'Sistémico',
    transmission: meta.transmission || 'Vectorial / Contacto',
    vectors: meta.vectors || [],
    symptomsDescription: meta.symptomsDescription || '',
    labDescription: meta.labDescription || '',
    keywords: [
      aplId.toLowerCase(),
      nombre.toLowerCase(),
      ...(meta.vectors || []),
      ...species.map((s) => s.toLowerCase()),
      ...profiles.map((p) => p.title.toLowerCase())
    ]
  };
};

/**
 * Mapea un registro de la base de datos AGENTE_FICHA de Kea Tools al formato canónico de agente clínico
 * para alimentar el árbol de decisión y razonamiento clínico qPCR.
 */
export const mapKeaRecordToAgentFicha = (record, canonicalMaster = QPCR_PROFILES_MASTER) => {
  if (!record || typeof record !== 'object') return null;

  // 1. Identificador
  const rawId = getFieldValue(record, 'ID_AGENTE', 'id_agente', 'CODIGO_AGENTE', 'codigo_agente', 'CODIGO', 'codigo', 'ID', 'id');
  const aplId = rawId
    ? (String(rawId).startsWith('APL-') || String(rawId).includes('-') ? String(rawId) : `APL-${String(rawId).padStart(3, '0')}`)
    : `APL-${String(record.id || 1).padStart(3, '0')}`;

  // 2. Nombre del agente
  const nombre = String(
    getFieldValue(record, 'NOMBRE', 'nombre', 'AGENTE', 'agente', 'PATOGENO', 'patogeno', 'NOMBRE_CIENTIFICO', 'nombre_cientifico') || 'Agente Infeccioso'
  ).trim();

  // 3. Grupo taxonómico o clínico
  const rawGroup = String(
    getFieldValue(record, 'GRUPO', 'grupo', 'GRUPO_TAXONOMICO', 'grupo_taxonomico', 'FAMILIA', 'familia', 'CATEGORIA', 'categoria') || 'Infeccioso'
  ).trim();
  const group = rawGroup.toUpperCase();

  // 4. Especie hospedera
  const rawSpecies = String(
    getFieldValue(record, 'ESPECIE', 'especie', 'HOSPEDERO', 'hospedero', 'ESPECIES', 'especies', 'ESPECIE_AFECTADA', 'especie_afectada') || 'Ambos'
  ).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  let species = ['Canino', 'Felino'];
  if (rawSpecies.includes('canin') && !rawSpecies.includes('felin') && !rawSpecies.includes('amb')) {
    species = ['Canino'];
  } else if (rawSpecies.includes('felin') && !rawSpecies.includes('canin') && !rawSpecies.includes('amb')) {
    species = ['Felino'];
  }

  // 5. Sintomatología y cuadro clínico
  const symptomsDescription = String(
    getFieldValue(record, 'SIGNOS_CLINICOS', 'signos_clinicos', 'SINTOMAS', 'sintomas', 'SINTOMATOLOGIA', 'sintomatologia', 'CUADRO_CLINICO', 'cuadro_clinico', 'DESCRIPCION_SINTOMAS', 'descripcion_sintomas') || ''
  ).trim();

  // 6. Hallazgos de laboratorio clínico
  const labDescription = String(
    getFieldValue(record, 'HALLAZGOS_LABORATORIO', 'hallazgos_laboratorio', 'HALLAZGOS_LAB', 'hallazgos_lab', 'LABORATORIO', 'laboratorio', 'ALTERACIONES_LABORATORIO', 'alteraciones_laboratorio') || ''
  ).trim();

  // 7. Órganos diana / blanco
  const targetOrgans = String(
    getFieldValue(record, 'ORGANOS_BLANCO', 'organos_blanco', 'ORGANOS_DIANA', 'organos_diana', 'ORGANO_BLANCO', 'organo_blanco', 'ORGANOS', 'organos') || 'Sistémico'
  ).trim();

  // 8. Mecanismo de transmisión y vectores
  const transmission = String(
    getFieldValue(record, 'TRANSMISION', 'transmision', 'VIA_TRANSMISION', 'via_transmision', 'MECANISMO_TRANSMISION', 'mecanismo_transmision') || 'Vectorial / Contacto'
  ).trim();

  const rawVectors = String(
    getFieldValue(record, 'VECTOR', 'vector', 'VECTORES', 'vectores', 'TRANSMISION_VECTORIAL', 'transmision_vectorial') || transmission
  ).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const vectors = [];
  if (rawVectors.includes('garrapata') || rawVectors.includes('rhipicephalus') || rawVectors.includes('amblyomma')) vectors.push('garrapata');
  if (rawVectors.includes('pulga') || rawVectors.includes('ctenocephalides')) vectors.push('pulga');
  if (rawVectors.includes('mosquito') || rawVectors.includes('aedes') || rawVectors.includes('culex')) vectors.push('mosquito');
  if (rawVectors.includes('orina') || rawVectors.includes('agua') || rawVectors.includes('roedor')) vectors.push('agua/orina');

  // 9. Regiones endémicas / País
  const countries = String(
    getFieldValue(record, 'PAIS_REGION', 'pais_region', 'REGIONES', 'regiones', 'ZONAS_ENDEMICAS', 'zonas_endemicas', 'DISTRIBUCION_GEOGRAFICA', 'distribucion_geografica', 'EPIDEMIOLOGIA', 'epidemiologia') || 'Colombia'
  ).trim();

  // 10. Matriz / Métodos diagnósticos
  const sampleType = String(
    getFieldValue(record, 'TIPO_MUESTRA', 'tipo_muestra', 'MATRIZ', 'matriz', 'MUESTRA', 'muestra', 'MUESTRA_BIOLOGICA', 'muestra_biologica') || 'Sangre EDTA'
  ).trim();

  const diagnosticMethods = String(
    getFieldValue(record, 'DIAGNOSTICO', 'diagnostico', 'METODOS_DIAGNOSTICOS', 'metodos_diagnosticos', 'PRUEBAS_DIAGNOSTICAS', 'pruebas_diagnosticas') || sampleType
  ).trim();

  // 11. Palabras clave generadas automáticamente del registro
  const keywordsSet = new Set([
    aplId.toLowerCase(),
    nombre.toLowerCase(),
    ...nombre.toLowerCase().split(/\s+/).filter((w) => w.length > 3),
    ...species.map((s) => s.toLowerCase()),
    ...vectors,
    group.toLowerCase(),
  ]);

  const combinedClinText = `${symptomsDescription} ${labDescription}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const clinicalTokens = [
    'anemia', 'trombocitopenia', 'leucocitosis', 'neutrofilia', 'linfopenia', 'monocitosis',
    'fiebre', 'vomito', 'diarrea', 'anorexia', 'hiporexia', 'letargia', 'decaimiento', 'perdida de peso',
    'uveitis', 'glaucoma', 'linfadenopatia', 'linfadenomegalia', 'esplenomegalia', 'hepatomegalia',
    'ictericia', 'hematuria', 'proteinuria', 'azotemia', 'uremia', 'poliuria', 'polidipsia',
    'petequias', 'epistaxis', 'palidez', 'cojera', 'dolor articular', 'poliartritis', 'convulsiones',
    'ataxia', 'paresia', 'tos', 'disnea', 'secrecion nasal', 'secrecion ocular', 'conjuntivitis',
    'aborto', 'infertilidad', 'alopecia', 'prurito', 'costras', 'descamacion'
  ];

  clinicalTokens.forEach((tok) => {
    if (combinedClinText.includes(tok)) {
      keywordsSet.add(tok);
    }
  });

  // 12. Explicaciones de síntomas personalizadas
  const symptomExplanations = {};
  clinicalTokens.forEach((tok) => {
    if (combinedClinText.includes(tok)) {
      symptomExplanations[tok] = `Signo asociado al cuadro de ${nombre}: compromiso en ${targetOrgans || 'tejidos diana'}.`;
    }
  });

  // 13. Perfiles asociados
  const rawProfiles = getFieldValue(record, 'PERFILES', 'perfiles', 'PERFIL_QPCR', 'perfil_qpcr', 'PERFILES_ASOCIADOS', 'perfiles_asociados');
  let profileCodes = [];
  if (Array.isArray(rawProfiles)) {
    profileCodes = rawProfiles;
  } else if (typeof rawProfiles === 'string' && rawProfiles.trim()) {
    profileCodes = rawProfiles.split(/[,;\n+]+/).map((s) => s.trim().toUpperCase()).filter(Boolean);
  } else if (AGENT_PROFILE_MAP && AGENT_PROFILE_MAP[aplId]) {
    profileCodes = AGENT_PROFILE_MAP[aplId];
  }

  const profiles = profileCodes.map((pc) => {
    const foundProf = (canonicalMaster || []).find((p) => p.code === pc || p.id === pc.toLowerCase());
    return {
      code: pc,
      title: foundProf?.title || foundProf?.nombrePlataformaPropuesto || pc,
      species: foundProf?.species || 'Felinos y Caninos',
      id: foundProf?.id || pc.toLowerCase(),
    };
  });

  return {
    id: aplId,
    idAgente: aplId,
    keaRecordId: record.id || null,
    name: nombre,
    group,
    species,
    sampleType,
    tipoMuestra: sampleType,
    matrix: sampleType,
    diagnosticMethods,
    targetOrgans,
    transmission,
    vectors,
    countries,
    symptomsDescription,
    labDescription,
    keywords: Array.from(keywordsSet),
    symptomExplanations,
    profiles,
    profileCodes,
    profilesCount: profiles.length,
    source: 'Kea Tools AGENTE_FICHA',
    estado: 'activo',
  };
};

export const keaService = {
  getConfig() {
    return {
      baseUrl: process.env.KEA_BASE_URL || DEFAULT_KEA_URL,
      hasToken: Boolean(process.env.KEA_API_TOKEN || DEFAULT_KEA_TOKEN),
    };
  },

  /**
   * Realiza la llamada HTTP paginada a Kea Tools y extrae la lista completa de registros
   */
  async fetchPatientsFromKea(customUrl, customToken) {
    const baseUrl = (customUrl || process.env.KEA_BASE_URL || DEFAULT_KEA_URL).replace(/\/$/, '');
    const recordsBase = baseUrl.includes('/records') ? baseUrl : `${baseUrl}/records`;
    const token = customToken || process.env.KEA_API_TOKEN || DEFAULT_KEA_TOKEN;

    if (!token) {
      throw new Error('No se ha configurado el KEA_API_TOKEN (Bearer token de OAuth).');
    }

    // Toda la tabla PACIENTE, sin tope de páginas; si una página falla, falla la lectura completa
    const rawRecords = await fetchAllKeaRecords(recordsBase, token, 'PACIENTE');
    const lastPayload = { meta: { total: rawRecords.length } };

    let ownersMap = null;
    try {
      ownersMap = await this.fetchOwnersMapFromKea();
    } catch (_) {}

    const mappedPatients = rawRecords.map((rec, i) => mapKeaRecordToPatient(rec, i, ownersMap));

    return {
      success: true,
      count: mappedPatients.length,
      patients: mappedPatients,
      raw: lastPayload,
    };
  },

  /**
   * Obtiene un mapa de búsqueda de Propietarios desde la tabla PROPIETARIO
   */
  async fetchOwnersMapFromKea() {
    const url = process.env.KEA_PROPIETARIOS_URL || DEFAULT_KEA_PROPIETARIOS_URL;
    const token = process.env.KEA_PROPIETARIOS_TOKEN || DEFAULT_KEA_PROPIETARIOS_TOKEN;
    const map = new Map();
    try {
      const owners = await fetchAllKeaRecords(url, token, 'PROPIETARIO');
      {
        owners.forEach((p) => {
          if (p.CODIGO) {
            map.set(String(p.CODIGO).trim(), p);
            map.set(String(p.CODIGO).trim().toLowerCase(), p);
          }
          if (p.id) {
            map.set(String(p.id), p);
          }
          if (p.NUMERO_DOCUMENTO) {
            map.set(String(p.NUMERO_DOCUMENTO).trim(), p);
          }
          if (p.NOMBRE) {
            const fullName = `${p.NOMBRE} ${p.APELLIDOS || ''}`.trim();
            map.set(fullName.toLowerCase(), p);
            map.set(fullName, p);
            map.set(String(p.NOMBRE).trim().toLowerCase(), p);
          }
        });
      }
    } catch (err) {
      console.warn('[Kea DB PROPIETARIO] Aviso al consultar tabla PROPIETARIO:', err.message);
    }
    return map;
  },

  /**
   * Diagnóstico del estado de la conexión a Kea Tools
   */
  async testConnection(customUrl, customToken) {
    const baseUrl = (customUrl || process.env.KEA_BASE_URL || DEFAULT_KEA_URL).replace(/\/$/, '');
    const url = baseUrl.includes('/records') ? baseUrl : `${baseUrl}/records`;
    const token = customToken || process.env.KEA_API_TOKEN || DEFAULT_KEA_TOKEN;

    try {
      const result = await this.fetchPatientsFromKea(url.replace('/records', ''), token);
      return {
        connected: true,
        status: 'OK',
        message: `Conexión exitosa con Kea Tools. Se obtuvieron ${result.count} registros.`,
        recordCount: result.count,
        sample: result.patients.slice(0, 3),
      };
    } catch (error) {
      if (error.code === 'API_MODE_DISABLED') {
        return {
          connected: false,
          code: 'API_MODE_DISABLED',
          message: 'La base de datos ZZ_PACIENTE fue encontrada en Kea, pero la opción "Activar API" está desactivada en su panel.',
          instruction: 'Para resolverlo: Ve a Kea Tools > Editar base de datos ZZ_PACIENTE > Pestaña API > Activa el interruptor "Habilitar integración vía API" y guarda los cambios.',
          details: error.details,
        };
      }
      if (error.status === 401 || error.code === 'UNAUTHORIZED') {
        return {
          connected: false,
          code: 'UNAUTHORIZED',
          message: 'El token de autorización OAuth expiró o no es válido.',
          instruction: 'Genera un nuevo token desde el formulario de la pestaña API de la base de datos en Kea Tools.',
        };
      }
      return {
        connected: false,
        code: error.code || 'UNKNOWN_ERROR',
        message: error.message,
        details: error.details || null,
      };
    }
  },

  /**
   * Construye el payload exacto para la base de datos Kea Tools (PROPIETARIO)
   */
  buildOwnerKeaPayload(data, nit = '900000001') {
    const rawFullName = data.ownerName || data.owner?.name || '';
    const firstName = data.ownerFirstName || data.owner?.firstName || (typeof rawFullName === 'string' && rawFullName ? rawFullName.split(' ')[0] : '') || data.firstName || 'Tutor';
    const lastName = data.ownerLastName || data.owner?.lastName || (typeof rawFullName === 'string' && rawFullName ? rawFullName.split(' ').slice(1).join(' ') : '') || data.lastName || 'General';
    const docType = (data.ownerDocumentType || data.documentType || data.owner?.documentType || 'CC').toUpperCase().replace(/[^A-Z]/g, '') || 'CC';
    const docNum = String(data.ownerDocumentNumber || data.documentNumber || data.owner?.documentNumber || Date.now().toString().slice(-8)).replace(/[^0-9A-Za-z-]/g, '');
    const code = data.ownerCode || data.code || data.owner?.code || (docNum ? `PROP-${docNum}` : `PROP-${Date.now().toString().slice(-6)}`);
    const dept = data.ownerDepartment || data.department || data.owner?.department || 'Bogotá D.C.';
    const city = data.ownerCity || data.city || data.municipality || data.owner?.city || 'Bogotá';
    const cleanNit = String(nit || data.clinicNit || data.nit || data.veterinaria || '900000001').replace(/[^0-9]/g, '') || '900000001';

    return {
      CODIGO: code,
      NOMBRE: firstName,
      APELLIDOS: lastName,
      TELEFONO: String(data.ownerPhone || data.phone || data.owner?.phone || '3000000000').replace(/[^0-9+]/g, ''),
      CORREO: data.ownerEmail || data.email || data.owner?.email || '',
      DIRECCION: data.ownerAddress || data.address || data.owner?.address || '',
      CIUDAD: city,
      DEPARTAMENTO: dept,
      MUNICIPIO: city,
      TIPO_DOCUMENTO_IDENTIDAD: docType,
      NUMERO_DOCUMENTO: docNum,
      ESTRATO: parseInt(data.ownerStratum || data.stratum || data.owner?.stratum) || 3,
      VETPLUS: Boolean(data.ownerHasVetPlus || data.hasVetPlus || data.owner?.hasVetPlus),
      CODIGO_VETPLUS: data.ownerVetPlusCode || data.vetPlusCode || data.owner?.vetPlusCode || '',
      VETERINARIA: cleanNit,
      ESTADO: 'activo',
      BUSQUEDA: `${firstName} ${lastName} · ${docType} ${docNum}`,
    };
  },

  /**
   * Crea un nuevo registro de Propietario en Kea Tools vía POST /records (tabla PROPIETARIO)
   */
  async createOwnerInKea(ownerData, nit = '900000001') {
    const url = (process.env.KEA_PROPIETARIOS_URL || DEFAULT_KEA_PROPIETARIOS_URL).replace(/\/$/, '') + '/records';
    const token = process.env.KEA_PROPIETARIOS_TOKEN || DEFAULT_KEA_PROPIETARIOS_TOKEN;
    const initialPayload = this.buildOwnerKeaPayload(ownerData, nit);
    let currentCode = initialPayload.CODIGO;
    let currentNit = initialPayload.VETERINARIA;

    for (let attempt = 1; attempt <= 4; attempt++) {
      const payload = {
        ...initialPayload,
        CODIGO: currentCode,
        VETERINARIA: currentNit,
      };

      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          body: JSON.stringify(payload),
        });
        const json = await res.json();

        if (res.status === 201 || (res.ok && json.status === 'success')) {
          console.log(`[Kea DB PROPIETARIO] Propietario creado con éxito: ${currentCode}`);
          return { success: true, code: currentCode, data: json.data || json };
        }

        const errMsg = String(json.data?.message || json.message || '');
        console.warn(`[Kea DB PROPIETARIO] Intento ${attempt} no exitoso (${errMsg})`);

        // Si Kea rechaza porque el NIT no existe en la base VETERINARIA, auto-reintentar con fallback '900000001'
        if (errMsg.includes('Veterinaria')) {
          currentNit = '900000001';
          continue;
        }

        // Si el registro ya existe, buscarlo para actualizarlo con PATCH
        if (errMsg.includes('ya existe') || errMsg.includes('único') || errMsg.includes('Código')) {
          try {
            const allOwners = await fetchAllKeaRecords(url, token, 'PROPIETARIO');
            const existing = allOwners.find(
              (p) =>
                p.CODIGO === currentCode ||
                (p.NUMERO_DOCUMENTO && payload.NUMERO_DOCUMENTO && String(p.NUMERO_DOCUMENTO).trim() === String(payload.NUMERO_DOCUMENTO).trim()) ||
                (p.NOMBRE && payload.NOMBRE && p.NOMBRE.toLowerCase() === payload.NOMBRE.toLowerCase() &&
                  p.APELLIDOS && payload.APELLIDOS && p.APELLIDOS.toLowerCase() === payload.APELLIDOS.toLowerCase())
            );
            if (existing && existing.id) {
              const updateUrl = `${url}/${existing.id}`;
              const patchPayload = {
                NOMBRE: payload.NOMBRE,
                APELLIDOS: payload.APELLIDOS,
                TELEFONO: payload.TELEFONO,
                CORREO: payload.CORREO,
                CIUDAD: payload.CIUDAD,
                DEPARTAMENTO: payload.DEPARTAMENTO,
                MUNICIPIO: payload.MUNICIPIO,
                TIPO_DOCUMENTO_IDENTIDAD: payload.TIPO_DOCUMENTO_IDENTIDAD,
                NUMERO_DOCUMENTO: payload.NUMERO_DOCUMENTO,
                ESTRATO: payload.ESTRATO,
                VETERINARIA: existing.VETERINARIA || currentNit,
                ESTADO: 'activo',
                BUSQUEDA: `${payload.NOMBRE} ${payload.APELLIDOS} · ${payload.TIPO_DOCUMENTO_IDENTIDAD} ${payload.NUMERO_DOCUMENTO}`,
              };
              const patchRes = await fetch(updateUrl, {
                method: 'PATCH',
                headers: {
                  'Authorization': `Bearer ${token}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify(patchPayload),
              });
              if (patchRes.ok || patchRes.status === 200) {
                console.log(`[Kea DB PROPIETARIO] Propietario ${existing.CODIGO} actualizado en Kea Tools (ID: ${existing.id})`);
                return { success: true, code: existing.CODIGO || currentCode, data: { ...existing, ...patchPayload } };
              }
            }
          } catch (patchErr) {
            console.warn('[Kea DB PROPIETARIO] Error en PATCH al propietario existente:', patchErr.message);
          }

          // Si no se pudo hacer patch, regenerar código único con sufijo aleatorio
          currentCode = `PROP-${payload.NUMERO_DOCUMENTO || 'TUT'}-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
          continue;
        }

        if (attempt === 4) {
          return { success: false, code: currentCode, error: json };
        }
      } catch (err) {
        console.warn(`[Kea DB PROPIETARIO] Error de red en intento ${attempt}:`, err.message);
        if (attempt === 4) {
          return { success: false, code: currentCode, error: err.message };
        }
      }
    }

    return { success: false, code: currentCode, error: 'No se pudo crear ni actualizar el tutor en Kea Tools' };
  },

  /**
   * Crea un nuevo registro de Paciente en Kea Tools vía POST /records (tabla PACIENTE)
   */
  async createPatientInKea(patientData) {
    const url = (process.env.KEA_BASE_URL || DEFAULT_KEA_URL).replace(/\/$/, '') + '/records';
    const token = process.env.KEA_API_TOKEN || DEFAULT_KEA_TOKEN;

    if (!token) {
      throw new Error('No se ha configurado el KEA_API_TOKEN.');
    }

    const patientCode = patientData.id || `PAC-${Date.now().toString().slice(-4)}`;
    // El paciente hereda el apellido del tutor cuando no trae uno propio
    const patientLastName = patientData.lastName || patientData.ownerLastName || patientData.owner?.lastName || '';
    const fullName = `${patientData.name || ''} ${patientLastName}`.trim() || 'Paciente sin nombre';
    const species = patientData.species || 'Canino';
    const breed = patientData.breed || 'Mestizo';
    // Peso solo si se conoce: PESO_KG es opcional en Kea y un valor inventado terminaría mostrándose como real
    const parsedWeight = parseFloat(String(patientData.weight || '').replace(',', '.').replace(/[^0-9.]/g, ''));
    const hasWeight = Number.isFinite(parsedWeight) && parsedWeight > 0;
    const rawNit = String(patientData.clinicNit || patientData.nit || patientData.veterinaria || patientData.codigoSedeNit || '').replace(/[^0-9]/g, '');
    const nit = rawNit || '900000001';
    const ownerName = patientData.ownerName || `${patientData.ownerFirstName || patientData.owner?.firstName || ''} ${patientData.ownerLastName || patientData.owner?.lastName || ''}`.trim() || patientData.owner?.name || 'Tutor no registrado';
    const preferredOwner = patientData.owner?.code || patientData.ownerCode || patientData.owner?.documentNumber || patientData.ownerDocumentNumber || ownerName || 'PROP-PRUEBA-01';

    // 1. Asegurar registro del Propietario en la tabla PROPIETARIO
    let finalOwner = preferredOwner;
    try {
      const ownerRes = await this.createOwnerInKea(patientData, nit);
      if (ownerRes && ownerRes.success && ownerRes.code) {
        finalOwner = ownerRes.code;
      } else {
        finalOwner = 'PROP-PRUEBA-01';
      }
    } catch (ownerErr) {
      console.warn('[Kea DB PROPIETARIO] Aviso al sincronizar tutor:', ownerErr.message);
      finalOwner = 'PROP-PRUEBA-01';
    }

    const symptoms = Array.isArray(patientData.medicalAdmission?.symptoms)
      ? patientData.medicalAdmission.symptoms.join(', ')
      : (patientData.symptoms || '');

    const birthDateStr = patientData.birthDate
      ? (String(patientData.birthDate).includes('T') ? patientData.birthDate : `${patientData.birthDate}T00:00:00-05:00`)
      : new Date().toISOString();

    const rawVetCode = patientData.attendingVetCode || patientData.vetCode || patientData.professionalCard || '';
    const safeVet = rawVetCode || (patientData.attendingVet && String(patientData.attendingVet).startsWith('TP-') ? patientData.attendingVet : undefined);

    let currentPatientCode = patientData.id && !patientData.id.startsWith('PAC-KEA-') && !patientData.id.startsWith('ZZ-PAC-')
      ? patientData.id
      : `PAC-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
    let currentOwner = finalOwner;
    let currentNit = nit;
    let currentVet = safeVet;

    let createdRecord = null;
    let lastError = null;

    for (let attempt = 1; attempt <= 4; attempt++) {
      const p = {
        CODIGO_PACIENTE: currentPatientCode,
        NOMBRE: fullName,
        ESPECIE: species,
        ESPECIE_OTRO: patientData.otherSpecies || '',
        RAZA: breed || 'Mestizo',
        SEXO: (patientData.sex || 'macho').toLowerCase().startsWith('h') ? 'hembra' : 'macho',
        EDAD: parseInt(patientData.age) || 1,
        ...(hasWeight ? { PESO_KG: parsedWeight } : {}),
        FECHA_NACIMIENTO: birthDateStr,
        PROPIETARIO: currentOwner,
        VETERINARIA: currentNit,
        ESTADO: (patientData.status || 'activo').toLowerCase(),
        SINTOMAS: symptoms,
        CONDICION_CORPORAL: patientData.medicalAdmission?.bodyCondition || patientData.bodyCondition || '3/5',
        ESTERILIZADO: Boolean(patientData.isSterilized),
        ASINTOMATICO: Boolean(patientData.medicalAdmission?.isAsymptomatic ?? patientData.isAsymptomatic ?? true),
        MICROCHIP: patientData.microchip || '',
        ALERGIAS: Boolean(patientData.hasAllergies),
        ALERGIAS_CUAL: patientData.allergies || '',
        VIAJE_EXTERIOR: Boolean(patientData.riskFactors?.recentTravel ?? patientData.recentTravel),
        ULTIMO_PAIS_VISITADO: patientData.riskFactors?.lastVisitedCountry || '',
        ESTADO_CLINICO: patientData.medicalAdmission?.generalCondition || patientData.generalCondition || 'Estable',
      };
      if (currentVet) p.VETERINARIO = currentVet;

      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          body: JSON.stringify(p),
        });

        const data = await response.json();

        if (response.status === 201 || (response.ok && (data.status === 'success' || !data.status))) {
          createdRecord = data.data || data;
          console.log(`[Kea DB PACIENTE] Paciente creado exitosamente: ${currentPatientCode} (ID: ${createdRecord.id})`);
          break;
        }

        const errMsg = String(data.data?.message || data.message || '');
        lastError = errMsg;
        console.warn(`[Kea DB PACIENTE] Intento ${attempt} no exitoso (${errMsg})`);

        if (errMsg.includes('único') || errMsg.includes('Código') || errMsg.includes('ya existe')) {
          currentPatientCode = `PAC-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
        }
        if (errMsg.includes('Propietario')) {
          currentOwner = 'PROP-PRUEBA-01';
        }
        if (errMsg.includes('Veterinaria')) {
          currentNit = '900000001';
        }
        if (errMsg.includes('Veterinario')) {
          currentVet = undefined;
        }
      } catch (err) {
        lastError = err.message;
        console.warn(`[Kea DB PACIENTE] Error de red en intento ${attempt}:`, err.message);
      }
    }

    if (!createdRecord) {
      const msg = lastError || 'Error al crear paciente en Kea tras 4 intentos';
      const err = new Error(msg);
      throw err;
    }

    const mapped = mapKeaRecordToPatient(createdRecord);
    if (patientData.attendingVet) {
      mapped.attendingVet = patientData.attendingVet;
    }
    return mapped;
  },

  /**
   * Actualiza un registro existente en Kea Tools vía PATCH /records/{id}
   */
  async updatePatientInKea(keaRecordId, updateData) {
    if (!keaRecordId) {
      throw new Error('Se requiere el ID de registro de Kea Tools para actualizar.');
    }

    const url = `${(process.env.KEA_BASE_URL || DEFAULT_KEA_URL).replace(/\/$/, '')}/records/${keaRecordId}`;
    const token = process.env.KEA_API_TOKEN || DEFAULT_KEA_TOKEN;

    const payload = {};
    if (updateData.weight !== undefined) {
      const w = parseFloat(String(updateData.weight).replace(',', '.').replace(/[^0-9.]/g, ''));
      if (Number.isFinite(w) && w > 0) payload.PESO_KG = w;
    }
    if (updateData.status !== undefined) {
      payload.ESTADO = updateData.status.toLowerCase();
    }
    if (updateData.age !== undefined) {
      payload.EDAD = String(updateData.age);
    }
    if (updateData.sex !== undefined) {
      payload.SEXO = updateData.sex.toLowerCase().startsWith('h') ? 'Hembra' : 'Macho';
    }
    if (updateData.breed !== undefined) {
      payload.RAZA = updateData.breed;
    }
    if (updateData.species !== undefined) {
      payload.ESPECIE = updateData.species;
    }
    if (updateData.name !== undefined || updateData.lastName !== undefined) {
      payload.NOMBRE = `${updateData.name || ''} ${updateData.lastName || ''}`.trim();
    }
    if (updateData.clinicNit !== undefined) {
      payload.VETERINARIA = String(updateData.clinicNit).replace(/[^0-9]/g, '');
    }
    if (updateData.ownerName !== undefined || updateData.owner?.name !== undefined) {
      payload.PROPIETARIO = updateData.ownerName || updateData.owner?.name;
    }

    if (Object.keys(payload).length === 0) {
      return null;
    }

    let response = await fetch(url, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    let data = await response.json();

    // Si Kea restringe PACIENTE.ESTADO a activo/inactivo, reintentar mapeando el estado general sin perder otros campos
    if ((!response.ok || data.status === 'error' || data.status === 'fail') && payload.ESTADO && !['activo', 'inactivo'].includes(payload.ESTADO)) {
      const fallbackStatus = payload.ESTADO === 'fallecido' ? 'inactivo' : 'activo';
      const fallbackPayload = { ...payload, ESTADO: fallbackStatus };
      response = await fetch(url, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(fallbackPayload),
      });
      data = await response.json();
    }

    if (!response.ok || data.status === 'error' || data.status === 'fail') {
      const msg = data.data?.message || data.message || `Error al actualizar paciente en Kea (HTTP ${response.status})`;
      const err = new Error(msg);
      err.status = response.status;
      err.details = data;
      throw err;
    }

    const updatedRecord = data.data || data;
    return mapKeaRecordToPatient(updatedRecord);
  },

  /**
   * Elimina un registro en Kea Tools vía DELETE /records/{id} (o borrado lógico PATCH ESTADO: inactivo)
   */
  async deletePatientInKea(keaRecordId) {
    if (!keaRecordId) {
      throw new Error('Se requiere el ID de registro de Kea Tools para eliminar.');
    }

    const url = `${(process.env.KEA_BASE_URL || DEFAULT_KEA_URL).replace(/\/$/, '')}/records/${keaRecordId}`;
    const token = process.env.KEA_API_TOKEN || DEFAULT_KEA_TOKEN;

    const response = await fetch(url, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json',
      },
    });

    const data = await response.json();

    // Si DELETE no está permitido por permisos en Kea (403), marcamos ESTADO: inactivo
    if (!response.ok || data.status === 'error') {
      if (response.status === 403 || data.code === 'FORBIDDEN') {
        return await this.updatePatientInKea(keaRecordId, { status: 'inactivo' });
      }
      const msg = data.data?.message || data.message || `Error al eliminar en Kea (HTTP ${response.status})`;
      const err = new Error(msg);
      err.status = response.status;
      throw err;
    }

    return { success: true, message: 'Registro eliminado con éxito en Kea Tools' };
  },

  /**
   * Obtiene la lista de veterinarias y clientes registrados en Kea Tools DB
   * Por defecto obtiene los registros más recientes (al final de la tabla) y los iniciales
   */
  async fetchVeterinariasFromKea({ limit = 100, offset = null, latestFirst = true } = {}) {
    const baseUrl = (process.env.KEA_VETERINARIA_URL || DEFAULT_KEA_VET_URL).replace(/\/$/, '');
    const token = process.env.KEA_VETERINARIA_TOKEN || DEFAULT_KEA_VET_TOKEN;

    if (!token) {
      throw new Error('No se ha configurado el KEA_VETERINARIA_TOKEN.');
    }

    // 1. Obtener primero el total de registros en la base de datos
    let total = 0;
    try {
      const metaRes = await fetch(`${baseUrl}/records?limit=1`, {
        headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' },
      });
      const metaData = await metaRes.json();
      total = metaData.meta?.total || 0;
    } catch (_) {}

    // 2. Si latestFirst es true y no se pasó offset, traer los registros más recientes del final de la tabla
    let resolvedOffset = offset;
    if (resolvedOffset === null || resolvedOffset === undefined) {
      if (latestFirst && total > 0) {
        resolvedOffset = Math.max(0, total - limit);
      } else {
        resolvedOffset = 0;
      }
    }

    const url = `${baseUrl}/records?limit=${limit}&offset=${resolvedOffset}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json',
      },
    });

    const data = await response.json();

    if (!response.ok || data.status === 'error') {
      const err = new Error(data.message || `Error HTTP ${response.status} de Kea Tools VETERINARIA`);
      err.status = response.status;
      throw err;
    }

    let rawRecords = Array.isArray(data.data) ? data.data : (Array.isArray(data) ? data : []);

    // Traer también la primera página para combinar clientes iniciales y evitar omisiones
    if (latestFirst && resolvedOffset > 0) {
      try {
        const firstRes = await fetch(`${baseUrl}/records?limit=100&offset=0`, {
          headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' },
        });
        const firstData = await firstRes.json();
        const firstRecs = Array.isArray(firstData.data) ? firstData.data : [];
        const seenIds = new Set(rawRecords.map((r) => r.id));
        for (const fr of firstRecs) {
          if (!seenIds.has(fr.id)) {
            rawRecords.push(fr);
            seenIds.add(fr.id);
          }
        }
      } catch (_) {}
    }

    const mappedClinics = rawRecords.map((rec, i) => mapKeaRecordToClinic(rec, i));

    return {
      success: true,
      count: mappedClinics.length,
      total: total || data.meta?.total || mappedClinics.length,
      clinics: mappedClinics,
      raw: data,
    };
  },

  /**
   * Crea un nuevo registro de Veterinaria / Cliente directamente en la BD Kea Tools vía POST /records
   */
  async createVeterinariaInKea(clinicData) {
    const url = `${(process.env.KEA_VETERINARIA_URL || DEFAULT_KEA_VET_URL).replace(/\/$/, '')}/records`;
    const token = process.env.KEA_VETERINARIA_TOKEN || DEFAULT_KEA_VET_TOKEN;

    if (!token) {
      throw new Error('No se ha configurado el KEA_VETERINARIA_TOKEN.');
    }

    const isIndep = Boolean(
      clinicData.type === 'independiente' ||
      clinicData.nombreEmpresa?.toLowerCase().startsWith('dr') ||
      clinicData.nombreVeterinaria?.toLowerCase().startsWith('dr')
    );

    const cleanNit = String(clinicData.nit || clinicData.cedula || '').replace(/[^0-9]/g, '').trim();
    const nombre = (clinicData.nombreEmpresa || clinicData.nombreVeterinaria || clinicData.nombreMedico || '').trim();
    const contrasena = (clinicData.contrasena || clinicData.password || clinicData.pin || '').trim();
    const email = (clinicData.correoFacturacion || clinicData.correos?.facturacion || clinicData.correos?.resultados || '').trim().toLowerCase();
    const telefono = (clinicData.telefonoPagos || clinicData.administrativa?.telefonoPagos || clinicData.telefonoDirectorMedico || clinicData.directorMedico?.telefono || '').trim();
    const keaCiudad = normalizeCityForKea(clinicData.ciudad || clinicData.recoleccion?.ciudad);
    const direccion = (clinicData.direccionFisica || clinicData.recoleccion?.direccionFisica || '').trim();
    const nombreDirector = (clinicData.nombreDirectorMedico || clinicData.directorMedico?.nombre || nombre).trim();
    const telefonoDirector = (clinicData.telefonoDirectorMedico || clinicData.directorMedico?.telefono || telefono).trim();

    const rawObs = String(clinicData.observaciones || '').trim();
    const obsWithPwd = contrasena 
      ? (rawObs.includes('[PWD:') ? rawObs.replace(/\[PWD:[^\]]+\]/i, `[PWD:${contrasena}]`) : (rawObs ? `[PWD:${contrasena}] ${rawObs}` : `[PWD:${contrasena}]`))
      : rawObs;

    const payload = {
      NIT: cleanNit,
      NOMBRE: nombre,
      EMAIL: email,
      CORREO_FACTURACION: email,
      TELEFONO: telefono,
      CIUDAD: keaCiudad,
      DIRECCION: direccion,
      NOMBRE_DIRECTOR: nombreDirector,
      TELEFONO_DIRECTOR: telefonoDirector,
      CAPACITADO_OSD: clinicData.capacitacionOSD || 'No',
      CAPACITACION_QPCR: clinicData.capacitacionQpcr === 'Otro' ? `Otro: ${clinicData.capacitacionQpcrOtro || ''}` : (clinicData.capacitacionQpcr || ''),
      NUM_VETERINARIOS: clinicData.cantidadVeterinarios || '',
      TIENE_ESPECIALISTAS: clinicData.cuentaConEspecialistas || (Array.isArray(clinicData.especialistas) && clinicData.especialistas.length > 0 ? 'Sí' : 'No'),
      ESPECIALIDAD: Array.isArray(clinicData.especialistas) ? clinicData.especialistas.join(', ') : (clinicData.especialistas || ''),
      FRECUENCIA_PCR_MENSUAL: clinicData.frecuenciaPcrMensual || '',
      MEDIO_CONOCIO_OSD: clinicData.medioConocisteOSD || '',
      OBSERVACIONES: obsWithPwd,
      ESTADO: 'activo',
      TIPO: isIndep ? 'independiente' : 'clinica',
      ESTADO_CARTERA: 'Habilitado',
      TIPO_PAGO: 'contado',
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok || data.status === 'error' || data.status === 'fail') {
      const msg = data.data?.message || data.message || `Error al crear veterinaria en Kea Tools (HTTP ${response.status})`;
      const err = new Error(msg);
      err.status = response.status;
      err.details = data;
      throw err;
    }

    const createdRecord = data.data || data;
    return mapKeaRecordToClinic(createdRecord);
  },

  /**
   * Obtiene la lista de médicos veterinarios registrados en la tabla VETERINARIO de Kea Tools DB
   * Opcionalmente filtrados por la clínica (NIT)
   */
  async fetchVeterinariosFromKea({ limit = 100, offset = 0, clinicNit = null } = {}) {
    const baseUrl = (process.env.KEA_MEDICOS_URL || DEFAULT_KEA_MEDICOS_URL).replace(/\/$/, '');
    const token = process.env.KEA_MEDICOS_TOKEN || DEFAULT_KEA_MEDICOS_TOKEN;

    if (!token) {
      throw new Error('No se ha configurado el KEA_MEDICOS_TOKEN.');
    }

    const url = `${baseUrl}/records?limit=${limit}&offset=${offset}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json',
      },
    });

    const data = await response.json();

    if (!response.ok || data.status === 'error') {
      const err = new Error(data.message || `Error HTTP ${response.status} de Kea Tools VETERINARIO`);
      err.status = response.status;
      throw err;
    }

    const rawRecords = Array.isArray(data.data) ? data.data : (Array.isArray(data) ? data : []);
    let mapped = rawRecords.map((rec, i) => mapKeaRecordToVeterinarian(rec, i));

    if (clinicNit) {
      const cleanTargetNit = String(clinicNit).replace(/[^0-9]/g, '');
      mapped = mapped.filter((v) => {
        const vNit = String(v.veterinariaNit || '').replace(/[^0-9]/g, '');
        return vNit && vNit === cleanTargetNit;
      });
    }

    return {
      success: true,
      count: mapped.length,
      total: data.meta?.total || mapped.length,
      veterinarians: mapped,
      raw: data,
    };
  },

  /**
   * Lee TODA la tabla VETERINARIA de Kea en páginas (solo lectura).
   * Falla si alguna página falla, para no tomar una lista incompleta como completa.
   */
  async fetchAllVeterinariasFromKea({ pageSize = 100, maxPages = 200 } = {}) {
    const baseUrl = (process.env.KEA_VETERINARIA_URL || DEFAULT_KEA_VET_URL).replace(/\/$/, '');
    const token = process.env.KEA_VETERINARIA_TOKEN || DEFAULT_KEA_VET_TOKEN;
    if (!token) throw new Error('No se ha configurado el KEA_VETERINARIA_TOKEN.');
    const records = await fetchAllKeaRecords(baseUrl, token, 'VETERINARIA', { maxPages });
    const total = records.length;
    const seen = new Set();
    const clinics = [];
    records.forEach((rec, i) => {
      const key = rec.id ?? `i${i}`;
      if (seen.has(key)) return;
      seen.add(key);
      clinics.push(mapKeaRecordToClinic(rec, i));
    });
    return { success: true, total: total || clinics.length, clinics };
  },

  /**
   * Lee TODA la tabla VETERINARIO (médicos) de Kea en páginas (solo lectura).
   */
  async fetchAllVeterinariosFromKea({ pageSize = 100, maxPages = 200 } = {}) {
    const baseUrl = (process.env.KEA_MEDICOS_URL || DEFAULT_KEA_MEDICOS_URL).replace(/\/$/, '');
    const token = process.env.KEA_MEDICOS_TOKEN || DEFAULT_KEA_MEDICOS_TOKEN;
    if (!token) throw new Error('No se ha configurado el KEA_MEDICOS_TOKEN.');
    const records = await fetchAllKeaRecords(baseUrl, token, 'VETERINARIO', { maxPages });
    const veterinarians = records.map((rec, i) => mapKeaRecordToVeterinarian(rec, i));
    return { success: true, total: veterinarians.length, veterinarians };
  },

  /** Médicos de Kea de una veterinaria (lee toda la tabla y filtra por NIT). */
  async fetchVeterinariosByClinicNit(clinicNit) {
    const { veterinarians } = await this.fetchAllVeterinariosFromKea();
    const target = String(clinicNit || '').replace(/[^0-9]/g, '');
    return veterinarians.filter((v) => {
      const vNit = String(v.veterinariaNit || '').replace(/[^0-9]/g, '');
      return vNit && vNit === target;
    });
  },

  /**
   * Registra un nuevo médico veterinario en la tabla VETERINARIO de Kea Tools DB y lo asocia al NIT de la clínica
   */
  async createVeterinarioInKea(vetData, clinicNit) {
    const url = `${(process.env.KEA_MEDICOS_URL || DEFAULT_KEA_MEDICOS_URL).replace(/\/$/, '')}/records`;
    const token = process.env.KEA_MEDICOS_TOKEN || DEFAULT_KEA_MEDICOS_TOKEN;

    if (!token) {
      throw new Error('No se ha configurado el KEA_MEDICOS_TOKEN.');
    }

    const cleanNit = String(clinicNit || vetData.veterinariaNit || '').replace(/[^0-9]/g, '').trim();
    const rawPass = String(vetData.password || vetData.contrasena || vetData.pin || '').trim();
    let rawObs = String(vetData.observaciones || '').trim();

    if (rawPass) {
      if (rawObs.includes('[PWD:')) {
        rawObs = rawObs.replace(/\[PWD:[^\]]+\]/i, `[PWD:${rawPass}]`);
      } else {
        rawObs = `[PWD:${rawPass}] ${rawObs}`.trim();
      }
    }
    if (cleanNit) {
      if (rawObs.includes('[CLINIC_NIT:')) {
        rawObs = rawObs.replace(/\[CLINIC_NIT:[^\]]+\]/i, `[CLINIC_NIT:${cleanNit}]`);
      } else {
        rawObs = `[CLINIC_NIT:${cleanNit}] ${rawObs}`.trim();
      }
    }

    const rawCity = (vetData.ciudad || '').trim();
    if (rawCity && !rawObs.includes('[CIUDAD:')) {
      rawObs = `[CIUDAD:${rawCity}] ${rawObs}`.trim();
    }

    const makePayload = (withNit = true, withCity = true) => ({
      NOMBRE: (vetData.nombre || '').trim(),
      TARJETA_PROFESIONAL: (vetData.tarjetaProfesional || '').trim(),
      NIT_CEDULA: String(vetData.cedula || '').replace(/[^0-9]/g, '').trim(),
      VETERINARIA: withNit ? cleanNit : '',
      SEDE: '', // Omitido/vacío para cumplir restricción FK de Kea
      TELEFONO: String(vetData.telefono || '').trim(),
      EMAIL: (vetData.email || '').trim().toLowerCase(),
      CORREO_FACTURACION: (vetData.correoFacturacion || vetData.email || '').trim().toLowerCase(),
      CIUDAD: withCity ? rawCity : '',
      ESPECIALIDAD: (vetData.especialidad || 'Medicina General').trim(),
      ESTADO: vetData.estado || 'activo',
      OBSERVACIONES: rawObs,
      // Columna de contraseña de la tabla VETERINARIO (además de la etiqueta [PWD:] de OBSERVACIONES)
      ...(rawPass ? { contrasena: rawPass } : {}),
    });

    let response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(makePayload(Boolean(cleanNit), Boolean(rawCity))),
    });

    let data = await response.json();

    // Si Kea falla por restricción de clave foránea en VETERINARIA o CIUDAD, reintentar sin las FK conflictivas
    const errMsg = String(data.data?.message || data.message || '');
    if (!response.ok || data.status === 'error' || data.status === 'fail' || errMsg.includes('referenciada')) {
      console.warn(`[Kea DB] Restricción FK en Kea Tools (${errMsg}). Reintentando inserción con campos referenciados normalizados...`);
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(makePayload(false, false)),
      });
      data = await response.json();
    }

    if (!response.ok || data.status === 'error' || data.status === 'fail') {
      const msg = data.data?.message || data.message || `Error al crear veterinario en Kea Tools (HTTP ${response.status})`;
      const err = new Error(msg);
      err.status = response.status;
      err.details = data;
      throw err;
    }

    const createdRecord = data.data || data;
    return mapKeaRecordToVeterinarian(createdRecord);
  },

  /**
   * Actualiza los datos de un médico veterinario en Kea Tools DB vía PATCH /records/{id}
   */
  async updateVeterinarioInKea(keaId, vetData) {
    if (!keaId) {
      throw new Error('Se requiere el ID de registro de Kea Tools para actualizar.');
    }

    const url = `${(process.env.KEA_MEDICOS_URL || DEFAULT_KEA_MEDICOS_URL).replace(/\/$/, '')}/records/${keaId}`;
    const token = process.env.KEA_MEDICOS_TOKEN || DEFAULT_KEA_MEDICOS_TOKEN;

    const payload = {};
    if (vetData.nombre) payload.NOMBRE = vetData.nombre.trim();
    if (vetData.tarjetaProfesional) payload.TARJETA_PROFESIONAL = vetData.tarjetaProfesional.trim();
    if (vetData.cedula) payload.NIT_CEDULA = String(vetData.cedula).replace(/[^0-9]/g, '').trim();
    if (vetData.veterinariaNit) payload.VETERINARIA = String(vetData.veterinariaNit).replace(/[^0-9]/g, '').trim();
    if (vetData.telefono) payload.TELEFONO = String(vetData.telefono).trim();
    if (vetData.email) payload.EMAIL = vetData.email.trim().toLowerCase();
    if (vetData.ciudad) payload.CIUDAD = vetData.ciudad.trim();
    if (vetData.especialidad) payload.ESPECIALIDAD = vetData.especialidad.trim();
    if (vetData.estado) payload.ESTADO = vetData.estado.toLowerCase();

    const newPass = String(vetData.password || vetData.contrasena || vetData.newPassword || '').trim();
    if (newPass) {
      payload.contrasena = newPass;
      const rawObs = String(vetData.observaciones || '').trim();
      if (rawObs.includes('[PWD:')) {
        payload.OBSERVACIONES = rawObs.replace(/\[PWD:[^\]]+\]/i, `[PWD:${newPass}]`);
      } else {
        payload.OBSERVACIONES = rawObs ? `[PWD:${newPass}] ${rawObs}` : `[PWD:${newPass}]`;
      }
    } else if (vetData.observaciones !== undefined) {
      payload.OBSERVACIONES = String(vetData.observaciones).trim();
    }

    let response = await fetch(url, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    let data = await response.json();

    // Si Kea restringe PACIENTE.ESTADO a activo/inactivo, reintentar mapeando el estado general sin perder otros campos
    if ((!response.ok || data.status === 'error' || data.status === 'fail') && payload.ESTADO && !['activo', 'inactivo'].includes(payload.ESTADO)) {
      const fallbackStatus = payload.ESTADO === 'fallecido' ? 'inactivo' : 'activo';
      const fallbackPayload = { ...payload, ESTADO: fallbackStatus };
      response = await fetch(url, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(fallbackPayload),
      });
      data = await response.json();
    }

    if (!response.ok || data.status === 'error' || data.status === 'fail') {
      const msg = data.data?.message || data.message || `Error al actualizar veterinario en Kea (HTTP ${response.status})`;
      const err = new Error(msg);
      err.status = response.status;
      err.details = data;
      throw err;
    }

    const updatedRecord = data.data || data;
    return mapKeaRecordToVeterinarian(updatedRecord);
  },

  /**
   * Consulta la lista oficial de precios qPCR desde Kea Tools (LISTA_PRECIOS)
   */
  async fetchListaPreciosFromKea() {
    const url = process.env.KEA_LISTA_PRECIOS_URL || DEFAULT_KEA_LISTA_PRECIOS_URL;
    const token = process.env.KEA_LISTA_PRECIOS_TOKEN || DEFAULT_KEA_LISTA_PRECIOS_TOKEN;

    try {
      const records = await fetchAllKeaRecords(url, token, 'LISTA_PRECIOS');
      if (Array.isArray(records)) {
        console.log(`[Kea DB LISTA_PRECIOS] Sincronizados ${records.length} registros de precios desde Kea Tools.`);
        return records;
      }
      return [];
    } catch (err) {
      console.warn('[Kea DB LISTA_PRECIOS] Fallo de conexión:', err.message);
      return [];
    }
  },

  /**
   * Consulta los perfiles qPCR directamente de la base de datos PERFIL en Kea Tools
   * y cruza sus precios desde la base de datos LISTA_PRECIOS
   */
  async fetchPerfilesFromKea() {
    const url = process.env.KEA_PERFILES_URL || DEFAULT_KEA_PERFILES_URL;
    const token = process.env.KEA_PERFILES_TOKEN || DEFAULT_KEA_PERFILES_TOKEN;

    try {
      const [records, priceRecords, perfilAgentes] = await Promise.all([
        fetchAllKeaRecords(url, token, 'PERFIL').catch((err) => {
          console.warn(`[Kea DB PERFIL] Error al consultar perfiles en Kea Tools: ${err.message}`);
          return null;
        }),
        this.fetchListaPreciosFromKea(),
        this.fetchPerfilAgentesFromKea(),
      ]);
      if (records === null) return null;

      if (!Array.isArray(records) || records.length === 0) {
        console.warn('[Kea DB PERFIL] Respuesta vacía de registros.');
        return null;
      }

      const hasPlatformRecords = records.some(
        (rec) => String(rec.UBICACION || '').toLowerCase().trim() === 'plataforma' ||
                 String(rec.ID_PERFIL || '').toUpperCase().startsWith('PPL-')
      );

      const activePlatformRecords = records.filter((rec) => {
        const isActive = String(rec.ESTADO || 'activo').toLowerCase().trim() !== 'inactivo';
        if (!isActive) return false;
        if (!hasPlatformRecords) return true;
        return String(rec.UBICACION || '').toLowerCase().trim() === 'plataforma' ||
               String(rec.ID_PERFIL || '').toUpperCase().startsWith('PPL-');
      });

      // Un registro repetido en PERFIL (mismo ID_PERFIL) mostraba el perfil dos veces en las
      // recomendaciones, con porcentajes casi iguales: se conserva solo el primero.
      const seenProfiles = new Set();
      let duplicates = 0;
      const mapped = activePlatformRecords
        .map((rec) => {
          const matchedPrice = resolveListaPrecioForProfile(rec, priceRecords);
          return mapKeaRecordToQpcrProfile(rec, QPCR_PROFILES_MASTER, matchedPrice);
        })
        .filter(Boolean)
        .filter((profile) => {
          const key = String(profile.idPerfil || profile.id || '').trim().toUpperCase();
          if (!key) return true;
          if (seenProfiles.has(key)) { duplicates += 1; return false; }
          seenProfiles.add(key);
          return true;
        });
      if (duplicates > 0) {
        console.warn(`[Kea DB PERFIL] Se ignoraron ${duplicates} registros repetidos (mismo ID_PERFIL). Conviene depurarlos en Kea.`);
      }

      // Agentes oficiales de cada perfil según PERFIL_AGENTE (prevalecen sobre el catálogo local)
      let withKeaAgents = 0;
      mapped.forEach((profile) => {
        const list = perfilAgentes?.[String(profile.idPerfil || '').trim().toUpperCase()];
        if (!Array.isArray(list) || list.length === 0) return;
        profile.agents = list.map((a) => a.name);
        profile.keaAgentNames = profile.agents;
        profile.nAgentes = list.length;
        profile.agentesIncluidosTexto = `${list.length} agentes infecciosos`;
        profile.agentSource = 'PERFIL_AGENTE';
        withKeaAgents += 1;
      });

      console.log(`[Kea DB PERFIL] Sincronizados exitosamente ${mapped.length} perfiles de plataforma desde Kea Tools (${withKeaAgents} con agentes de PERFIL_AGENTE).`);
      return mapped;
    } catch (err) {
      console.warn('[Kea DB PERFIL] Fallo de conexión:', err.message);
      return null;
    }
  },

  /**
   * Consulta las fichas de agentes infecciosos directamente de la base de datos AGENTE_FICHA en Kea Tools
   * para alimentar el árbol de decisión y razonamiento clínico qPCR.
   */
  async fetchAgentesFichaFromKea(customUrl, customToken) {
    const now = Date.now();
    if (!customToken && (now < agenteFichaAuthInvalidUntil || now < keaRateLimitUntil)) {
      return null;
    }

    const baseUrl = customUrl || process.env.KEA_AGENTE_FICHA_URL || DEFAULT_KEA_AGENTE_FICHA_URL;
    const token = customToken || process.env.KEA_AGENTE_FICHA_TOKEN || DEFAULT_KEA_AGENTE_FICHA_TOKEN;

    if (!token) {
      console.warn('[Kea DB AGENTE_FICHA] No se ha configurado KEA_AGENTE_FICHA_TOKEN.');
      return null;
    }

    try {
      let records;
      try {
        records = await fetchAllKeaRecords(baseUrl, token, 'AGENTE_FICHA');
      } catch (err) {
        if (err.status === 401 || err.status === 403) {
          agenteFichaAuthInvalidUntil = Date.now() + 10 * 60 * 1000;
          console.warn(`[Kea DB AGENTE_FICHA] Token inválido o sin permiso (HTTP ${err.status}). Usando catálogo local durante 10 min.`);
        } else if (err.status === 429) {
          keaRateLimitUntil = Date.now() + 60 * 1000;
          console.warn('[Kea DB AGENTE_FICHA] Límite de peticiones (HTTP 429). Enfriando 60s.');
        } else {
          console.warn(`[Kea DB AGENTE_FICHA] Error al consultar fichas de agentes en Kea Tools: ${err.message}`);
        }
        return null;
      }

      if (!Array.isArray(records) || records.length === 0) {
        console.warn('[Kea DB AGENTE_FICHA] Respuesta vacía de fichas de agentes.');
        return null;
      }

      const mapped = records
        .map((rec) => mapKeaRecordToAgentFicha(rec, QPCR_PROFILES_MASTER))
        .filter(Boolean);

      console.log(`[Kea DB AGENTE_FICHA] Sincronizadas exitosamente ${mapped.length} fichas de agentes desde Kea Tools.`);
      return mapped;
    } catch (err) {
      console.warn('[Kea DB AGENTE_FICHA] Fallo de conexión:', err.message);
      return null;
    }
  },

  /**
   * Consulta las fichas de agentes infecciosos en Kea Tools (AGENTE_FICHA).
   * La antigua tabla ZZ_PLAT_AGENTE ya no existe: si AGENTE_FICHA falla se usa el catálogo local.
   */
  async fetchAgentsFromKea() {
    try {
      const fichaAgents = await this.fetchAgentesFichaFromKea();
      if (Array.isArray(fichaAgents) && fichaAgents.length > 0) {
        return fichaAgents;
      }
    } catch (err) {
      console.warn('[Kea DB] Error al consultar AGENTE_FICHA, usando catálogo local:', err.message);
    }
    return null;
  },

  /**
   * Relación oficial Perfil ↔ Agente (tabla PERFIL_AGENTE de Kea Tools).
   * Devuelve un mapa { 'PPL-001': [{ name, idAgenteBd, ubicacion }], ... } o null si no está disponible.
   * Se pagina (la tabla supera los 100 registros) y se guarda en memoria 60 s.
   */
  async fetchPerfilAgentesFromKea(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && perfilAgenteCache && now - perfilAgenteCacheAt < 60 * 1000) {
      return perfilAgenteCache;
    }
    const baseUrl = (process.env.KEA_PERFIL_AGENTE_URL || DEFAULT_KEA_PERFIL_AGENTE_URL).replace(/\/$/, '');
    const token = process.env.KEA_PERFIL_AGENTE_TOKEN;
    if (!token) {
      console.warn('[Kea DB PERFIL_AGENTE] No se ha configurado KEA_PERFIL_AGENTE_TOKEN; se usan los agentes del catálogo local.');
      return perfilAgenteCache;
    }
    if (now < keaRateLimitUntil) return perfilAgenteCache;

    try {
      let records;
      try {
        records = await fetchAllKeaRecords(baseUrl, token, 'PERFIL_AGENTE');
      } catch (err) {
        if (err.status === 429) keaRateLimitUntil = Date.now() + 60 * 1000;
        console.warn(`[Kea DB PERFIL_AGENTE] ${err.message}; se usan los agentes del catálogo local.`);
        return perfilAgenteCache;
      }

      const map = {};
      records.forEach((rec) => {
        const idPerfil = String(rec.ID_PERFIL || '').trim().toUpperCase();
        const name = String(rec.AGENTE || '').trim();
        if (!idPerfil || !name) return;
        if (String(rec.ESTADO || 'activo').toLowerCase().trim() === 'inactivo') return;
        const list = map[idPerfil] || (map[idPerfil] = []);
        if (!list.some((a) => a.name.toLowerCase() === name.toLowerCase())) {
          list.push({ name, idAgenteBd: rec.ID_AGENTE_BD ?? null, ubicacion: rec.UBICACION || '' });
        }
      });

      perfilAgenteCache = map;
      perfilAgenteCacheAt = now;
      console.log(`[Kea DB PERFIL_AGENTE] ${records.length} relaciones perfil-agente sincronizadas (${Object.keys(map).length} perfiles).`);
      return map;
    } catch (err) {
      console.warn('[Kea DB PERFIL_AGENTE] Fallo de conexión:', err.message);
      return perfilAgenteCache;
    }
  },

  /**
   * Inicia la actividad/instancia de Solicitud de Muestra qPCR en el flujo de Kea Tools
   * mediante el endpoint de envío de formulario (external-submissions), el cual además
   * registra la solicitud en la base de datos SOLICITUD_MUESTRA.
   * Si falla la API de formulario, realiza fallback a /databases/SOLICITUD_MUESTRA/records.
   */
  async createSolicitudMuestraInKea(patient, examData) {
    try {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
      let rand = '';
      for (let i = 0; i < 4; i++) rand += chars.charAt(Math.floor(Math.random() * chars.length));
      const codigo = `SOL-${y}${m}${d}-${hh}${mm}${ss}-${rand}`;

      // Offset UTC-5 Colombia
      const utcMs = now.getTime() + (now.getTimezoneOffset() * 60000);
      const bogotaDate = new Date(utcMs - (5 * 3600000));
      const by = bogotaDate.getFullYear();
      const bm = String(bogotaDate.getMonth() + 1).padStart(2, '0');
      const bd = String(bogotaDate.getDate()).padStart(2, '0');
      const bh = String(bogotaDate.getHours()).padStart(2, '0');
      const bmin = String(bogotaDate.getMinutes()).padStart(2, '0');
      const bs = String(bogotaDate.getSeconds()).padStart(2, '0');
      const fechaCreacion = `${by}-${bm}-${bd}T${bh}:${bmin}:${bs}-05:00`;
      const rawSampleDate = examData.sampleCollectionDate || examData.fechaTomaMuestra || '';
      const fechaTomaMuestra = rawSampleDate ? String(rawSampleDate).split('T')[0] : `${by}-${bm}-${bd}`;
      const rawSampleTime = examData.sampleCollectionTime || examData.horaTomaMuestra || '';
      const cleanSampleTime = rawSampleTime ? String(rawSampleTime).trim() : `${bh}:${bmin}:00`;
      const horaTomaMuestraForm = cleanSampleTime.slice(0, 5);
      const horaTomaMuestra = cleanSampleTime.length === 5 ? `${cleanSampleTime}:00` : cleanSampleTime;
      const fechaTomaMuestraDb = `${fechaTomaMuestra}T00:00:00-05:00`;

      let valorBruto = 0;
      if (typeof examData.totalPrice === 'number') {
        valorBruto = examData.totalPrice;
      } else if (typeof examData.price === 'number') {
        valorBruto = examData.price;
      } else if (examData.totalPrice) {
        const parsed = parseInt(String(examData.totalPrice).replace(/[^0-9]/g, ''), 10);
        valorBruto = isNaN(parsed) ? 0 : parsed;
      }

      // VETERINARIA debe ser el NIT numérico (clave foránea en tabla VETERINARIA)
      const clinicNitRaw = examData.clinicNit || examData.clinic?.nit || examData.clinic?.NIT || patient?.clinicNit || patient?.nit || '900000001';
      const clinicNit = String(clinicNitRaw).replace(/[^0-9]/g, '') || '900000001';
      const clinicName = examData.clinicName || examData.clinic?.nombreVeterinaria || examData.clinic?.nombreMedico || '';

      // PACIENTE debe ser el código del paciente en Kea (clave foránea en tabla PACIENTE, e.g. PAC-PRUEBA-01)
      const pacienteCodigo = patient?.id || patient?.CODIGO_PACIENTE || patient?.CODIGO || examData.patientId || 'PAC-PRUEBA-01';

      const clinicCity = examData.clinicCity || examData.clinic?.recoleccion?.ciudad || examData.clinic?.ciudad || patient?.owner?.city || 'Bogotá';
      const clinicAddress = examData.clinicAddress || examData.clinic?.recoleccion?.direccion || examData.clinic?.recoleccion?.direccionFisica || examData.clinic?.sedes?.[0]?.direccionFisica || examData.clinic?.sedes?.[0]?.direccion || patient?.owner?.address || 'Sede Principal';
      const clinicPhone = examData.clinicPhone || examData.clinic?.directorMedico?.telefono || examData.clinic?.administrativa?.telefonoPagos || patient?.owner?.phone || '3002075292';
      const clinicEmail = examData.clinicEmail || examData.clinic?.correos?.resultados || examData.clinic?.correos?.facturacion || 'analistadedatos@osdiagnostic.com';

      // VETERINARIO: clave foránea en la tabla VETERINARIO (tarjeta profesional del médico).
      let veterinarioCodigo = examData.vetCode || examData.veterinarioCodigo || patient?.vetCode || null;
      if (!veterinarioCodigo && typeof examData.requestedBy === 'string' && examData.requestedBy.startsWith('TP-')) {
        veterinarioCodigo = examData.requestedBy;
      }
      if (!veterinarioCodigo && Array.isArray(examData.clinic?.veterinariosAsociados)) {
        const reqName = String(examData.requestedBy || patient?.attendingVet || '').trim().toLowerCase();
        const foundVet = examData.clinic.veterinariosAsociados.find(
          (v) => v?.nombre && v.nombre.trim().toLowerCase() === reqName && v.tarjetaProfesional
        );
        if (foundVet?.tarjetaProfesional) {
          veterinarioCodigo = foundVet.tarjetaProfesional;
        }
      }

      const formatAgentList = (items = []) => items.map((a) => {
        if (typeof a === 'object' && a !== null) {
          const code = a.code || a.id || '';
          const name = a.name || a.title || '';
          return code ? `${code} · ${name}` : name;
        }
        return String(a || '').trim();
      }).filter(Boolean);

      let perfilSolicitud = '';
      let perfilCodes = '';
      if (Array.isArray(examData.profiles) && examData.profiles.length > 0) {
        perfilCodes = examData.profiles.map((p) => p.code || p.id || p.title || p.name).filter(Boolean).join(' + ');
        perfilSolicitud = examData.profiles.map((p) => {
          const code = p.id || p.code || '';
          const title = p.title || p.name || '';
          return code ? `${code} · ${title} [qPCR]` : `${title} [qPCR]`;
        }).join(' + ');
      } else if (examData.testName) {
        perfilCodes = examData.testName;
        perfilSolicitud = examData.testName.includes('[qPCR]') ? examData.testName : `${examData.testName} [qPCR]`;
      } else {
        perfilCodes = 'Panel qPCR';
        perfilSolicitud = 'Panel Diagnóstico Molecular qPCR';
      }

      let agentesOriginalesList = [];
      let agentesFinalesList = [];
      let agentesExtraList = [];

      if (Array.isArray(examData.profiles) && examData.profiles.length > 0) {
        examData.profiles.forEach((p) => {
          agentesOriginalesList.push(...formatAgentList(p.originalAgents || p.agents || []));
          agentesFinalesList.push(...formatAgentList(p.agents || []));
          agentesExtraList.push(...formatAgentList(p.extraAgents || []));
        });
      } else if (examData.targets) {
        const targetsList = String(examData.targets).split(',').map((s) => s.trim()).filter(Boolean);
        agentesOriginalesList = targetsList;
        agentesFinalesList = targetsList;
      }

      const agentesPerfil = agentesFinalesList.join('\n');
      const agentesAdicionales = agentesExtraList.join('\n');

      const toSiNo = (val) => (val === true ? 'si' : val === false ? 'no' : '');
      const rf = { ...(patient?.riskFactors || {}), ...(examData.riskFactors || {}) };
      const ma = {
        ...(patient?.medicalAdmission || {}),
        ...(examData.medicalAdmission || {}),
        ...(examData.prevention || {}),
        ...(examData.consultationType ? { consultationType: examData.consultationType } : {}),
        ...(examData.generalCondition ? { generalCondition: examData.generalCondition } : {}),
      };
      const vs = { ...(patient?.healthMetrics?.vitalSigns || {}), ...(examData.vitalSigns || {}) };
      const ch = { ...(patient?.cuadroHematico || patient?.medicalAdmission?.cuadroHematico || {}), ...(examData.cuadroHematico || {}) };
      const hc = { ...(patient?.historiaClinica || patient?.medicalAdmission?.historiaClinica || {}), ...(examData.historiaClinica || {}) };

      const consultationType = ma.consultationType || 'Consulta';
      const generalCondition = ma.generalCondition || 'Estable';
      const tipoViviendaText = rf.housingType === 'Otro' && rf.otherHousingType ? rf.otherHousingType : (rf.housingType || '');

      const clinicalNotes = examData.clinicalObservations || examData.observations || examData.notes || '';
      // Recolección de muestras faltantes de una solicitud con recepción parcial (mismo examen, no se factura de nuevo)
      const faltantes = examData.missingSamplesOf && examData.missingSamplesOf.codigo ? examData.missingSamplesOf : null;
      const obsParts = [];
      if (faltantes) {
        obsParts.push(
          `RECOLECCIÓN DE MUESTRAS FALTANTES — complemento de la solicitud ${faltantes.codigo}` +
          `${faltantes.codigoMuestra ? ` (muestra ${faltantes.codigoMuestra})` : ''}. ` +
          'Es el mismo examen de la solicitud original, con recepción parcial: no es un examen nuevo ni se factura de nuevo.'
        );
        obsParts.push(`MUESTRAS FALTANTES: ${(faltantes.samples || []).join(', ')}`);
      }
      if (perfilSolicitud) obsParts.push(`PERFIL: ${perfilSolicitud}`);
      if (agentesPerfil) obsParts.push(`AGENTES PERFIL:\n${agentesPerfil}`);
      if (agentesAdicionales) obsParts.push(`AGENTES ADICIONALES:\n${agentesAdicionales}`);
      obsParts.push(`TOMA DE MUESTRA: Fecha: ${fechaTomaMuestra} | Hora: ${horaTomaMuestraForm}`);
      obsParts.push(`ADMISIÓN CLÍNICA: Tipo consulta: ${consultationType} | Estado general: ${generalCondition}`);
      obsParts.push(
        `ENTORNO DEL PACIENTE: Hábitat: ${rf.habitat || 'No especificado'} | Zona de residencia: ${rf.housingArea || 'No especificada'}${tipoViviendaText ? ` | Vivienda: ${tipoViviendaText}` : ''}`
      );
      if (clinicalNotes) obsParts.push(`OBSERVACIONES CLÍNICAS:\n${clinicalNotes}`);
      const observaciones = obsParts.join('\n\n') || 'Solicitud generada desde el portal veterinario';

      const sampleTypeText = examData.sampleType ||
        (Array.isArray(examData.samples) ? examData.samples.map((s) => s.name || s).filter(Boolean).join(', ') : '') ||
        'Muestra biológica';
      const sampleNorm = normalizeText(sampleTypeText);
      const muestrasConfirmadas = {
        edta: sampleNorm.includes('edta') || sampleNorm.includes('sangre'),
        suero: sampleNorm.includes('suero'),
        orina: sampleNorm.includes('orina'),
        materia_fecal: sampleNorm.includes('fecal') || sampleNorm.includes('heces') || sampleNorm.includes('materia fecal'),
        hisopado: sampleNorm.includes('hisop'),
        raspado: sampleNorm.includes('raspado'),
        biopsia: sampleNorm.includes('biopsia'),
        otro: false,
      };
      if (!Object.values(muestrasConfirmadas).some(Boolean)) {
        muestrasConfirmadas.otro = true;
      }

      const isControl = examData.examType === 'control';
      const isUrgent = String(examData.urgency || '').toLowerCase().includes('urgente');
      const pesoKgNum = parseFloat(String(patient?.weight || '').replace(/[^0-9.]/g, ''));

      const detalleViaje = [
        rf.recentTravelDepartment,
        rf.recentTravelDetails,
        rf.lastVisitedCountry && rf.lastVisitedCountry !== 'Ninguno' ? rf.lastVisitedCountry : '',
      ].filter((v, i, arr) => v && arr.indexOf(v) === i).join(' - ');

      // Consultar en paralelo los registros reales en Kea (*Sel) para replicar campos calculados/relaciones del formulario
      const vetTableUrl = process.env.KEA_VETERINARIA_URL || DEFAULT_KEA_VET_URL;
      const vetTableTok = process.env.KEA_VETERINARIA_TOKEN || DEFAULT_KEA_VET_TOKEN;
      const medTableUrl = process.env.KEA_MEDICOS_URL || DEFAULT_KEA_MEDICOS_URL;
      const medTableTok = process.env.KEA_MEDICOS_TOKEN || DEFAULT_KEA_MEDICOS_TOKEN;
      const pacTableUrl = process.env.KEA_BASE_URL || DEFAULT_KEA_URL;
      const pacTableTok = process.env.KEA_API_TOKEN || DEFAULT_KEA_TOKEN;
      const propTableUrl = process.env.KEA_PROPIETARIOS_URL || DEFAULT_KEA_PROPIETARIOS_URL;
      const propTableTok = process.env.KEA_PROPIETARIOS_TOKEN || DEFAULT_KEA_PROPIETARIOS_TOKEN;

      const [vetMatches, clinicVetsRaw, pacMatches] = await Promise.all([
        fetchKeaRecordsByQuery(vetTableUrl, vetTableTok, `NIT__eq=${encodeURIComponent(clinicNit)}`),
        fetchKeaRecordsByQuery(medTableUrl, medTableTok, `VETERINARIA__eq=${encodeURIComponent(clinicNit)}`),
        fetchKeaRecordsByQuery(pacTableUrl, pacTableTok, `CODIGO_PACIENTE__eq=${encodeURIComponent(pacienteCodigo)}`),
      ]);
      const vetRecord = vetMatches[0] || null;
      const patientRecord = pacMatches[0] || null;
      const resolvedOwnerCode = patient?.owner?.code || patientRecord?.PROPIETARIO || '';
      const propMatches = resolvedOwnerCode
        ? await fetchKeaRecordsByQuery(propTableUrl, propTableTok, `CODIGO__eq=${encodeURIComponent(resolvedOwnerCode)}`)
        : [];
      const ownerRecord = propMatches[0] || null;

      // Resolver médico veterinario y su registro exacto en VETERINARIO
      const requestedVetName = String(examData.requestedBy || patient?.attendingVet || '').trim();
      const requestedVetNorm = toKeaSlug(requestedVetName);
      let matchedMv = clinicVetsRaw.find((v) => {
        const tp = String(v.TARJETA_PROFESIONAL || '').trim();
        const nom = toKeaSlug(v.NOMBRE);
        return (veterinarioCodigo && tp && tp === String(veterinarioCodigo).trim()) ||
          (requestedVetNorm && nom && nom === requestedVetNorm);
      }) || null;
      if (matchedMv?.TARJETA_PROFESIONAL && !veterinarioCodigo) {
        veterinarioCodigo = matchedMv.TARJETA_PROFESIONAL;
      }

      const resolvedClinicName = vetRecord?.NOMBRE || clinicName || examData.clinic?.nombreVeterinaria || '';
      const resolvedVetName = matchedMv?.NOMBRE || requestedVetName || vetRecord?.NOMBRE_DIRECTOR || 'Dr. Asignado';
      const mvCodesList = clinicVetsRaw.map((v) => v.TARJETA_PROFESIONAL).filter(Boolean);
      const mvClinicaCodigos = veterinarioCodigo
        ? `TARJETA_PROFESIONAL__eq=${veterinarioCodigo}`
        : (mvCodesList.length > 0 ? `TARJETA_PROFESIONAL__in=${mvCodesList.join(',')}` : 'TARJETA_PROFESIONAL__eq=__NONE__');

      // Mapear valores de selección a slugs en minúsculas sin tildes (consistente con el formulario Kea)
      const mapConsultaSlug = (val) => {
        const s = toKeaSlug(val);
        if (s.includes('urgencia')) return 'urgencias';
        if (s.includes('control') || s.includes('seguimiento')) return 'control';
        if (s.includes('remision') || s.includes('interconsulta')) return 'remision';
        if (s.includes('chequeo') || s.includes('preventivo') || s.includes('tamizaje')) return 'chequeo_preventivo';
        return 'consulta';
      };
      const mapEstadoSlug = (val) => {
        const s = toKeaSlug(val);
        if (s.includes('critic')) return 'critico';
        if (s.includes('reservado')) return 'reservado';
        if (s.includes('leve') || s.includes('decaido')) return 'leve';
        return 'estable';
      };
      const mapHabitatSlug = (val) => {
        const s = toKeaSlug(val);
        if (s.includes('exterior') && !s.includes('mixt')) return 'exterior';
        if (s.includes('mixt')) return 'mixto';
        if (s.includes('interior')) return 'interiores';
        return s || '';
      };
      const mapZonaSlug = (val) => {
        const s = toKeaSlug(val);
        if (s.includes('rural')) return 'rural';
        if (s.includes('urban')) return 'urbana';
        return s || '';
      };

      const tipoConsultaKea = mapConsultaSlug(consultationType);
      const estadoGeneralKea = mapEstadoSlug(generalCondition);
      const habitatKea = mapHabitatSlug(rf.habitat);
      const zonaResidenciaKea = mapZonaSlug(rf.housingArea);

      // Calcular horario laboral / siguiente día hábil
      const bogotaHourNum = parseInt(bh, 10);
      const bogotaDay = bogotaDate.getDay(); // 0=Dom, 6=Sáb
      const isOutsideHours = bogotaDay === 0 || bogotaDay === 6 || bogotaHourNum < 8 || bogotaHourNum >= 17;
      const nextBizDate = new Date(bogotaDate.getTime());
      nextBizDate.setDate(nextBizDate.getDate() + 1);
      while (nextBizDate.getDay() === 0 || nextBizDate.getDay() === 6) {
        nextBizDate.setDate(nextBizDate.getDate() + 1);
      }
      const nby = nextBizDate.getFullYear();
      const nbm = String(nextBizDate.getMonth() + 1).padStart(2, '0');
      const nbd = String(nextBizDate.getDate()).padStart(2, '0');
      const siguienteDiaHabil = `${nby}-${nbm}-${nbd}T08:00:00-05:00`;
      const dayNames = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
      const siguienteDiaHabilTexto = `${dayNames[nextBizDate.getDay()]} ${nbd}/${nbm}/${nby} a las 8:00 a. m.`;

      const syndsArr = Array.isArray(examData.syndromes) ? examData.syndromes : [];
      const findingsArr = Array.isArray(examData.findings) ? examData.findings : [];

      // 1. Iniciar flujo de trabajo en Kea Tools mediante external-submissions (crea actividad + registro en BD)
      const formPayload = {
        codeType: null,
        unit: null,
        quantity: null,
        form: {
          data: {
            clienteNuevo: 'no',
            clienteNuevoNombre: '',
            clienteNuevoNitCedula: '',
            clienteNuevoTarjetaProfesional: '',
            clienteNuevoCelular: '',
            clienteNuevoCorreo: '',
            clienteNuevoZona: '',
            filtroVetTexto: vetRecord?.BUSQUEDA || resolvedClinicName || clinicNit,
            filtroVetQuery: clinicNit ? `NIT__eq=${clinicNit}` : 'NIT__eq=__NONE__',
            veterinariaSel: vetRecord || {},
            nit: clinicNit,
            razonSocial: resolvedClinicName,
            tipoPago: vetRecord?.TIPO_PAGO || examData.clinic?.tipoPago || 'contado',
            estadoCartera: vetRecord?.ESTADO_CARTERA || examData.clinic?.estadoCartera || 'Habilitado',
            clienteNoFacturable: vetRecord?.NO_FACTURABLE ?? 'false',
            descuentoGeneralPct: vetRecord?.DESCUENTO_GENERAL_PCT ?? '',
            sedeSel: examData.sedeSel || {},
            ciudadSel: examData.ciudadSel || {},
            ciudad: clinicCity,
            sedeNueva: false,
            nuevaSedeNombre: '',
            nuevaSedeTelefono: '',
            nuevaSedeCodigo: '',
            sedeExisteSel: {},
            nuevaSede: 'no',
            nitVeterinaria: clinicNit,
            nombreSede: examData.clinic?.sedes?.[0]?.nombreSede || patient?.sedeNombre || '',
            zonaRecoleccion: examData.zonaRecoleccion || '',
            codigoSede: examData.codigoSede || '',
            direccionRecoleccion: clinicAddress,
            mvClinicaSel: clinicVetsRaw,
            mvClinicaCodigos,
            veterinarioSel: matchedMv || {},
            veterinarioNuevo: false,
            nuevoMvNombre: '',
            nuevoMvTarjeta: '',
            nuevoMvTelefono: '',
            nuevoMvEmail: '',
            mvExisteSel: {},
            nuevoMvBusqueda: '',
            nuevoVeterinario: 'no',
            nombreVeterinario: resolvedVetName,
            tarjetaProfesional: veterinarioCodigo || '',
            correoReporte: clinicEmail,
            confirmarCorreoReporte: clinicEmail,
            telefonoContacto: clinicPhone,
            propietarioSel: ownerRecord || {},
            propietarioNuevo: false,
            nuevoPropTipoDoc: '',
            nuevoPropDocumento: '',
            nuevoPropNombre: '',
            nuevoPropApellidos: '',
            nuevoPropTelefono: '',
            nuevoPropCorreo: '',
            nuevoPropDireccion: '',
            nuevoPropEstrato: '',
            nuevoPropDepartamento: '',
            nuevoPropMunicipio: '',
            nuevoPropCodigo: '',
            nuevoPropBusqueda: '',
            propExisteSel: {},
            nuevoPropietario: 'no',
            pacienteSel: patientRecord || {},
            pacienteNuevo: false,
            nuevoPacNombre: '',
            nuevoPacEspecieSel: {},
            nuevoPacEspecieOtro: '',
            nuevoPacRaza: '',
            nuevoPacSexo: '',
            nuevoPacFechaNacimiento: '',
            nuevoPacEsterilizado: false,
            nuevoPacMicrochip: '',
            nuevoPacAlergias: false,
            nuevoPacAlergiasCual: '',
            nuevoPacViajeExterior: false,
            nuevoPacPais: '',
            nuevoPacEspecie: '',
            nuevoPacCodigo: '',
            pacExisteSel: {},
            nuevoPaciente: 'no',
            nombrePaciente: patient?.fullName || patient?.name || 'Paciente',
            especiePaciente: patient?.species || 'Canino',
            sexoPaciente: (patient?.sex || '').toLowerCase().startsWith('h') ? 'hembra' : 'macho',
            edadPaciente: String(patient?.age || ''),
            razaPaciente: patient?.breed || 'Mestizo',
            esterilizadoPaciente: patient?.isSterilized ? 'si' : 'no',
            alergiasPaciente: patient?.hasAllergies ? (patient?.allergies || 'si') : 'no',
            microchipPaciente: (patient?.microchip && patient.microchip !== 'Sin microchip') ? patient.microchip : '',
            viajeExteriorPaciente: rf.recentTravel ? 'si' : 'no',
            nombrePropietario: ownerRecord ? `${ownerRecord.NOMBRE || ''} ${ownerRecord.APELLIDOS || ''}`.trim() : (patient?.owner?.name || ''),
            codigoPaciente: pacienteCodigo,
            codigoPropietario: ownerRecord?.CODIGO || resolvedOwnerCode,
            fechaNacimientoPaciente: patient?.birthDate
              ? (String(patient.birthDate).includes('T') ? patient.birthDate : `${patient.birthDate}T00:00:00-05:00`)
              : '',
            tipoConsulta: tipoConsultaKea,
            estadoGeneral: estadoGeneralKea,
            asintomatico: Boolean(examData.isAsymptomatic),
            sindromesSel: syndsArr,
            sindromesCodigos: syndsArr.join(', '),
            hallazgosSel: findingsArr,
            hallazgosExamenFisico: findingsArr.join(', '),
            otrosSintomas: ma.otherSymptoms || '',
            sindromesTexto: syndsArr.join(', '),
            hallazgosTexto: findingsArr.join(', '),
            condicionClinica: examData.isAsymptomatic ? 'asintomatico' : 'sintomatico',
            resumenClinico: [perfilSolicitud, clinicalNotes].filter(Boolean).join(' | '),
            observacionesClinicas: clinicalNotes,
            pesoKg: isNaN(pesoKgNum) ? '' : pesoKgNum,
            condicionCorporal: ma.bodyCondition || '3/5',
            temperatura: vs.temperature && vs.temperature !== 'No registrada' ? vs.temperature : '',
            frecCardiaca: vs.heartRate && vs.heartRate !== 'No registrada' ? vs.heartRate : '',
            frecRespiratoria: vs.respiratoryRate && vs.respiratoryRate !== 'No registrada' ? vs.respiratoryRate : '',
            estadoMucosas: vs.mucosa && vs.mucosa !== 'No registrada' ? vs.mucosa : '',
            tllcSegundos: vs.capillaryRefillTime && vs.capillaryRefillTime !== 'No registrado' ? vs.capillaryRefillTime : '',
            antecedentes: patient?.medicalBackground || '',
            hematocritoPct: ch.hematocrito || '',
            hemoglobina: ch.hemoglobina || '',
            leucocitos: ch.leucocitos || '',
            plaquetas: ch.plaquetas || '',
            frotis: ch.frotis || '',
            obsHemograma: ch.observaciones || '',
            hemogramaPrevio: ch.hasPreviousClinicalExam === true ? 'si' : (ch.hasPreviousClinicalExam === false ? 'no' : ''),
            comentariosExamenesPrevios: hc.notes || '',
            historiaClinicaAdjunto: [],
            cuadroHematico: [],
            habitat: habitatKea,
            zonaResidencia: zonaResidenciaKea,
            tipoVivienda: tipoViviendaText,
            contactoExterno: toSiNo(rf.contactOutside?.hasContact),
            contactoExternoCual: rf.contactOutside?.contactType || '',
            conviveAnimales: toSiNo(rf.livesWithOtherAnimals),
            especiesConvive: Array.isArray(rf.cohabitingSpecies) ? rf.cohabitingSpecies.join(', ') : (rf.cohabitingSpecies || ''),
            viajesRecientes: toSiNo(rf.recentTravel),
            detalleViaje,
            aguaNoPotable: toSiNo(Boolean(rf.outdoorWater)),
            zonasRurales: toSiNo(Boolean(rf.ruralAccess)),
            ectoparasitos: toSiNo(Boolean(rf.parasiteExposure)),
            rescateCostero: toSiNo(Boolean(rf.coastalRescue)),
            lugarRescateCostero: rf.coastalRescueLocation || '',
            otrosRiesgos: rf.otherRiskFactors || '',
            vacunacionEstado: ma.vaccinationStatus || examData.vaccinationStatus || '',
            vacunacionFecha: ma.lastVaccinationDate || examData.lastVaccinationDate || '',
            desparasitacionEstado: ma.dewormingStatus || examData.dewormingStatus || '',
            desparasitacionFecha: ma.lastDewormingDate || examData.lastDewormingDate || '',
            notasPrevencion: ma.preventionNotes || examData.preventionNotes || '',
            tipoSolicitud: isUrgent ? 'urgente' : (isControl ? 'control' : 'normal'),
            tipoExamen: isControl ? 'control' : 'normal',
            mvEntregaEnLaboratorio: false,
            muestraOriginalSel: {},
            codigoMuestraOriginal: examData.previousExamCode || faltantes?.codigoMuestra || '',
            muestraAnteriorSel: {},
            resultadoExamenAnterior: '',
            codigoMuestraAnterior: examData.previousExamCode || '',
            muestraOrigen: '',
            fechaPrimeraMuestra: '',
            dentroDeVentana: 'Sin fecha',
            agentesControlSel: [],
            agentesControl: '',
            nAgentesControl: 0,
            esControl: isControl,
            esContramuestra: false,
            especieFiltroPerfil: patient?.species || 'Canino',
            perfilSel: perfilCodes,
            agentesPerfilSel: agentesFinalesList,
            agentesExtraSel: agentesExtraList,
            agentesPerfilBaseSel: agentesOriginalesList,
            agentesPerfilOriginal: agentesOriginalesList.join('; '),
            agentesQuitados: '',
            agentesAgregados: agentesExtraList.join('; '),
            agentesFinales: agentesFinalesList.join('; '),
            cambiosPerfil: String(examData.replacementCount || 0),
            precioPerfilSel: [],
            verTodoCatalogo: false,
            filtroServicios: '',
            servicios: [{ servicioSel: {}, codigoServicio: '', matrizSel: {} }],
            valorEstimado: String(valorBruto),
            valorBruto,
            valorConDescuentos: valorBruto,
            resumenExamenes: faltantes ? `Muestras faltantes de ${faltantes.codigo} · ${perfilSolicitud}` : perfilSolicitud,
            fechaTomaMuestra,
            horaTomaMuestra: horaTomaMuestraForm,
            muestrasConfirmadas,
            muestrasConfirmadasTexto: sampleTypeText,
            horaTomaMuestraBd: horaTomaMuestra,
            medioPagoDeclarado: vetRecord?.TIPO_PAGO || examData.clinic?.tipoPago || 'contado',
            observaciones,
            vetplusAsegurado: Boolean(examData.hasVetPlusInsurance),
            codigoPoliza: examData.vetPlusCode || '',
            autorizacionMv: true,
            codigoSolicitud: codigo,
            modalidad: 'mensajero_propio',
            fueraDeHorario: isOutsideHours ? 'si' : 'no',
            siguienteDiaHabil,
            siguienteDiaHabilTexto,
            origen: 'portal_veterinarios',
            prefijoCodigo: 'SOL',
            laboratorioSugerido: clinicCity,
            estadoSolicitud: 'Orden creada',
            lineaNegocio: 'molecular',
            fechaCreacion,
            estadoActivo: 'activo',
            esPropietarioNuevo: 'no',
            esPacienteNuevo: 'no',
            esSedeNueva: 'no',
            esVeterinarioNuevo: 'no',
          },
          metadata: {},
        },
      };

      // Motivo por el que no arrancó el proceso de Kea (queda guardado en la orden para revisarlo)
      let workflowError = null;
      if (DEFAULT_KEA_SOLICITUD_FORM_URL && DEFAULT_KEA_SOLICITUD_FORM_TOKEN) {
        try {
          const formRes = await fetch(DEFAULT_KEA_SOLICITUD_FORM_URL, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${DEFAULT_KEA_SOLICITUD_FORM_TOKEN}`,
              'Accept': 'application/json',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(formPayload),
          });
          const formJson = await formRes.json();
          if (formRes.ok) {
            console.log(`[Kea Workflow] Actividad iniciada en Kea Tools: ${codigo} (instance_id: ${formJson.instance_id}, process: ${formJson.process})`);
            // El código que vale es el de la columna CODIGO de SOLICITUD_MUESTRA: se confirma en Kea
            // por si el flujo asignó uno propio en vez del enviado como codigoSolicitud.
            const keaRecord = await findCreatedSolicitudInKea(codigo, pacienteCodigo, now.getTime());
            if (keaRecord?.CODIGO && keaRecord.CODIGO !== codigo) {
              console.log(`[Kea Workflow] Kea asignó el código ${keaRecord.CODIGO} (el portal envió ${codigo}).`);
            }
            return {
              ...formJson,
              CODIGO: keaRecord?.CODIGO || codigo,
              codigoConfirmado: Boolean(keaRecord?.CODIGO),
              keaDbRecordId: keaRecord?.id || null,
              id: formJson.instance_id || formJson.historyprocess || null,
              instanceId: formJson.instance_id || null,
              historyProcess: formJson.historyprocess || null,
              processId: formJson.process || null,
              idP: formJson.idP || null,
              workflowStarted: true,
            };
          }
          workflowError = `HTTP ${formRes.status}: ${String(formJson?.message || JSON.stringify(formJson)).slice(0, 300)}`;
          console.warn(`[Kea Workflow] external-submissions rechazado (HTTP ${formRes.status}):`, formJson);
        } catch (workflowErr) {
          workflowError = String(workflowErr.message || workflowErr).slice(0, 300);
          console.warn('[Kea Workflow] Error al invocar external-submissions, usando fallback BD:', workflowErr.message);
        }
      } else {
        workflowError = 'Falta configurar KEA_SOLICITUD_FORM_URL / KEA_SOLICITUD_FORM_TOKEN.';
      }
      console.error(`[Kea Workflow] ⚠️ El proceso "Solicitud y diagnóstico molecular" NO se inició para ${codigo}; `
        + `se registra solo en la tabla (el laboratorio no la verá en su bandeja). Motivo: ${workflowError}`);

      // 2. Fallback directo a la tabla SOLICITUD_MUESTRA si falló la API del flujo
      const payload = {
        CODIGO: codigo,
        VALOR_BRUTO: valorBruto,
        CORREO_REPORTE: clinicEmail,
        FECHA_CREACION: fechaCreacion,
        ORIGEN: 'portal_veterinarios',
        ESTADO: 'Orden creada',
        MODALIDAD: 'mensajero_propio',
        CIUDAD: clinicCity,
        TELEFONO_CONTACTO: clinicPhone,
        DIRECCION_RECOLECCION: clinicAddress,
        PACIENTE: pacienteCodigo,
        VETERINARIA: clinicNit,
        FECHA_TOMA_MUESTRA: fechaTomaMuestraDb,
        HORA_TOMA_MUESTRA: horaTomaMuestra,
        TIPO_SOLICITUD: isUrgent ? 'urgente' : 'normal',
        OBSERVACIONES: observaciones,
      };

      if (veterinarioCodigo) {
        payload.VETERINARIO = veterinarioCodigo;
      }
      if (faltantes?.codigoMuestra) {
        payload.CODIGO_MUESTRA_ORIGINAL = faltantes.codigoMuestra;
      }

      const url = `${DEFAULT_KEA_SOLICITUDES_URL}/records`;
      const token = DEFAULT_KEA_SOLICITUDES_TOKEN;

      for (let attempt = 1; attempt <= 4; attempt++) {
        try {
          const response = await fetch(url, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json',
              'Accept': 'application/json',
            },
            body: JSON.stringify(payload),
          });

          const resJson = await response.json();
          if (response.ok && (resJson.status === 'success' || !resJson.status)) {
            console.log(`[Kea DB SOLICITUD_MUESTRA] Solicitud creada por fallback en Kea Tools: ${codigo}`);
            const created = resJson.data || resJson;
            return { ...created, CODIGO: created?.CODIGO || codigo, codigoConfirmado: Boolean(created?.CODIGO), workflowStarted: false, workflowError };
          } else {
            const msg = (resJson.message || JSON.stringify(resJson)).toLowerCase();
            console.warn(`[Kea DB SOLICITUD_MUESTRA] Intento ${attempt} rechazado:`, resJson.message || resJson);
            if (msg.includes('veterinaria') && payload.VETERINARIA !== '900000001') {
              payload.VETERINARIA = '900000001';
              continue;
            }
            if (msg.includes('paciente') && payload.PACIENTE !== 'PAC-PRUEBA-01') {
              payload.PACIENTE = 'PAC-PRUEBA-01';
              continue;
            }
            if (msg.includes('veterinario') && payload.VETERINARIO) {
              delete payload.VETERINARIO;
              continue;
            }
            return { ...payload, id: null, workflowStarted: false, notRegistered: true, workflowError };
          }
        } catch (postErr) {
          console.warn(`[Kea DB SOLICITUD_MUESTRA] Error en intento ${attempt}:`, postErr.message);
          if (attempt === 4) {
            return { ...payload, id: null, workflowStarted: false, notRegistered: true, workflowError };
          }
        }
      }
    } catch (err) {
      console.warn('[Kea DB SOLICITUD_MUESTRA] Error al conectar con Kea Tools:', err.message);
      return null;
    }
  },

  /**
   * Consulta el catálogo ESTADO_MUESTRA desde Kea Tools (con caché en memoria de 5 min)
   */
  /**
   * Actualiza (PATCH) un registro de la tabla VETERINARIA en Kea Tools.
   * `fields` usa los nombres de columna de Kea (NOMBRE, EMAIL, ESTADO, ESTADO_CARTERA, ...).
   */
  async updateVeterinariaInKea(keaRecordId, fields = {}) {
    if (!keaRecordId) {
      throw new Error('Se requiere el ID de registro de Kea Tools para actualizar la veterinaria.');
    }
    const url = `${(process.env.KEA_VETERINARIA_URL || DEFAULT_KEA_VET_URL).replace(/\/$/, '')}/records/${keaRecordId}`;
    const token = process.env.KEA_VETERINARIA_TOKEN || DEFAULT_KEA_VET_TOKEN;

    const payload = Object.fromEntries(
      Object.entries(fields).filter(([, v]) => v !== undefined && v !== null)
    );
    if (payload.CIUDAD) payload.CIUDAD = matchKeaCity(payload.CIUDAD);
    if (Object.keys(payload).length === 0) return null;

    const send = async (body) => {
      const response = await fetch(url, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      return { response, data, failed: !response.ok || data.status === 'error' || data.status === 'fail' };
    };

    let { response, data, failed } = await send(payload);

    // Si Kea rechaza la ciudad (columna con opciones fijas), guardar el resto de los cambios
    if (failed && payload.CIUDAD && response.status !== 401 && response.status !== 403 && response.status !== 404) {
      const { CIUDAD, ...withoutCity } = payload;
      const retry = await send(withoutCity);
      if (!retry.failed) {
        console.warn(`[Kea DB] Kea rechazó la ciudad "${CIUDAD}" para la veterinaria #${keaRecordId}; se guardó el resto de los datos.`);
        const result = retry.data.data || retry.data || {};
        return { ...result, _cityRejected: CIUDAD };
      }
    }

    if (failed) {
      const msg = data.data?.message || data.message || `Error al actualizar veterinaria en Kea (HTTP ${response.status})`;
      const err = new Error(msg);
      err.status = response.status;
      err.details = data;
      throw err;
    }
    return data.data || data;
  },

  /**
   * Actualiza (PATCH) una solicitud de la tabla SOLICITUD_MUESTRA en Kea Tools (p. ej. su ESTADO)
   */
  async updateSolicitudMuestraInKea(keaRecordId, fields = {}) {
    if (!keaRecordId) {
      throw new Error('Se requiere el ID de registro de Kea Tools para actualizar la solicitud.');
    }
    const url = `${(process.env.KEA_SOLICITUDES_URL || DEFAULT_KEA_SOLICITUDES_URL).replace(/\/$/, '')}/records/${keaRecordId}`;
    const token = process.env.KEA_SOLICITUDES_TOKEN || DEFAULT_KEA_SOLICITUDES_TOKEN;

    const response = await fetch(url, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(fields),
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok || data.status === 'error' || data.status === 'fail') {
      const msg = data.data?.message || data.message || `Error al actualizar solicitud en Kea (HTTP ${response.status})`;
      const err = new Error(msg);
      err.status = response.status;
      throw err;
    }
    return data.data || data;
  },

  async fetchEstadoMuestraFromKea(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && cachedEstadoMuestraCatalog && (now - lastEstadoMuestraSyncTs < 5 * 60 * 1000)) {
      return cachedEstadoMuestraCatalog;
    }

    const url = process.env.KEA_ESTADO_MUESTRA_URL || DEFAULT_KEA_ESTADO_MUESTRA_URL;
    const token = process.env.KEA_ESTADO_MUESTRA_TOKEN || DEFAULT_KEA_ESTADO_MUESTRA_TOKEN;

    try {
      {
        const records = await fetchAllKeaRecords(url, token, 'ESTADO_MUESTRA');
        if (Array.isArray(records) && records.length > 0) {
          cachedEstadoMuestraCatalog = records;
          lastEstadoMuestraSyncTs = now;
          return cachedEstadoMuestraCatalog;
        }
      }
    } catch (err) {
      console.warn('[Kea DB ESTADO_MUESTRA] Aviso al consultar catálogo:', err.message);
    }

    return cachedEstadoMuestraCatalog || DEFAULT_ESTADO_MUESTRA_CATALOG;
  },

  /**
   * Consulta todas las solicitudes registradas en SOLICITUD_MUESTRA (paginado)
   */
  /**
   * Escribe en la columna de adjuntos de PACIENTE (por defecto "Archivos_adjuntos") la lista de
   * enlaces a los archivos del paciente. Devuelve true si Kea la guardó.
   * Si Kea no reconoce la columna, se avisa una vez y se deja de intentar hasta reiniciar.
   */
  async updatePatientAttachmentsInKea(keaRecordId, attachmentsText) {
    const field = getAdjuntosField();
    if (!keaRecordId || !field || adjuntosFieldRejected === field) return false;

    const url = `${(process.env.KEA_BASE_URL || DEFAULT_KEA_URL).replace(/\/$/, '')}/records/${keaRecordId}`;
    const token = process.env.KEA_API_TOKEN || DEFAULT_KEA_TOKEN;
    const response = await fetch(url, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ [field]: attachmentsText || null }),
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok || data.status === 'error' || data.status === 'fail') {
      const msg = data.data?.message || data.message || `HTTP ${response.status}`;
      if (/claves? no v[aá]lidas?/i.test(msg)) {
        adjuntosFieldRejected = field;
        console.warn(`[Kea Adjuntos] Kea no reconoce la columna "${field}" en PACIENTE; los adjuntos no se registran en Kea. Revisa KEA_PACIENTE_ADJUNTOS_FIELD.`);
        return false;
      }
      throw new Error(msg);
    }
    console.log(`[Kea Adjuntos] Archivos registrados en el paciente #${keaRecordId}.`);
    return true;
  },

  async fetchSolicitudesMuestraFromKea() {
    const baseUrl = `${(process.env.KEA_SOLICITUDES_URL || DEFAULT_KEA_SOLICITUDES_URL).replace(/\/$/, '')}/records`;
    const token = process.env.KEA_SOLICITUDES_TOKEN || DEFAULT_KEA_SOLICITUDES_TOKEN;

    try {
      // Toda la tabla; si una página falla no se devuelve una lista a medias
      const allRecords = await fetchAllKeaRecords(baseUrl, token, 'SOLICITUD_MUESTRA');
      lastSolicitudesCompletas = allRecords;
      return allRecords;
    } catch (err) {
      if (err.status === 429) keaRateLimitUntil = Date.now() + 60 * 1000;
      if (lastSolicitudesCompletas) {
        console.warn(`[Kea DB SOLICITUD_MUESTRA] ${err.message}; se usa la última lista completa (${lastSolicitudesCompletas.length} solicitudes).`);
        return lastSolicitudesCompletas;
      }
      console.warn('[Kea DB SOLICITUD_MUESTRA] Aviso al consultar solicitudes:', err.message);
      return [];
    }
  },

  /**
   * Traduce un ESTADO de SOLICITUD_MUESTRA usando el catálogo ESTADO_MUESTRA y su regla VISIBLE_MV
   * hacia el paso de seguimiento qPCR (0..3: Solicitud creada, Muestra recibida, En análisis qPCR, Resultado enviado)
   * y la etiqueta visible exacta para el veterinario (incluyendo Parcial y Cancelada).
   */
  resolveKeaSampleStatus(estadoRaw, estadoCatalog = DEFAULT_ESTADO_MUESTRA_CATALOG, prevStep = 0, prevVisibleLabel = '') {
    const rawText = String(estadoRaw || '').trim();
    const norm = normalizeText(rawText);
    const catalog = Array.isArray(estadoCatalog) && estadoCatalog.length > 0 ? estadoCatalog : DEFAULT_ESTADO_MUESTRA_CATALOG;

    const matched = catalog.find(
      (item) => normalizeText(item.NOMBRE) === norm || (item.NOMBRE_VISIBLE && normalizeText(item.NOMBRE_VISIBLE) === norm)
    );

    const stepLabels = ['Solicitud creada', 'Muestra recibida', 'En análisis qPCR', 'Resultado enviado'];
    const safePrevStep = typeof prevStep === 'number' && prevStep >= 0 && prevStep <= 3 ? prevStep : 0;

    // Respetar estados internos ocultos al veterinario (VISIBLE_MV === false: p. ej. En tránsito / Retenida)
    if (matched && matched.VISIBLE_MV === false) {
      const orden = Number(matched.ORDEN) || 0;
      const safeStep = orden <= 2 ? 0 : Math.min(safePrevStep, 2);
      const fallbackLabel = orden <= 2
        ? 'Solicitud creada'
        : (prevVisibleLabel && !['en transito', 'retenida'].includes(normalizeText(prevVisibleLabel))
            ? prevVisibleLabel
            : stepLabels[safeStep]);
      return {
        currentStep: safeStep,
        visibleLabel: fallbackLabel,
        keaEstado: matched.NOMBRE || rawText,
        visibleToMv: false,
        isCancelled: false,
      };
    }

    if (norm.includes('cancelad') || Number(matched?.ORDEN) === 8) {
      return {
        currentStep: safePrevStep,
        visibleLabel: matched?.NOMBRE_VISIBLE || 'Cancelada',
        keaEstado: matched?.NOMBRE || rawText || 'Cancelada',
        visibleToMv: true,
        isCancelled: true,
      };
    }
    if (norm.includes('resultado emitido') || norm.includes('resultado enviado') || Number(matched?.ORDEN) === 7) {
      return {
        currentStep: 3,
        visibleLabel: matched?.NOMBRE_VISIBLE || 'Resultado enviado',
        keaEstado: matched?.NOMBRE || rawText,
        visibleToMv: true,
        isCancelled: false,
      };
    }
    if (norm.includes('proceso analitico') || norm.includes('analisis qpcr') || Number(matched?.ORDEN) === 5) {
      return {
        currentStep: 2,
        visibleLabel: matched?.NOMBRE_VISIBLE || 'En análisis qPCR',
        keaEstado: matched?.NOMBRE || rawText,
        visibleToMv: true,
        isCancelled: false,
      };
    }
    if (norm.includes('parcial') || Number(matched?.ORDEN) === 4) {
      return {
        currentStep: 1,
        visibleLabel: matched?.NOMBRE_VISIBLE || 'Parcial',
        keaEstado: matched?.NOMBRE || rawText,
        visibleToMv: true,
        isCancelled: false,
      };
    }
    if (norm.includes('recibida en laboratorio') || norm.includes('muestra recibida') || Number(matched?.ORDEN) === 3) {
      return {
        currentStep: 1,
        visibleLabel: matched?.NOMBRE_VISIBLE || 'Muestra recibida',
        keaEstado: matched?.NOMBRE || rawText,
        visibleToMv: true,
        isCancelled: false,
      };
    }

    return {
      currentStep: 0,
      visibleLabel: matched?.NOMBRE_VISIBLE || 'Solicitud creada',
      keaEstado: matched?.NOMBRE || rawText || 'Orden creada',
      visibleToMv: true,
      isCancelled: false,
    };
  },
};

export default keaService;

