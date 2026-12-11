from .justjoin import JustJoin
from .nofluffjobs import NoFluffJobs
from .pracuj import Pracuj
from .theprotocol import TheProtocol
from .olx import Olx
from .linkedin import LinkedIn
from .remotive import Remotive
from .listing import SolidJobs, InHire
from .cbop import Cbop

ALL = [JustJoin, NoFluffJobs, Pracuj, TheProtocol, Olx, LinkedIn, Remotive, SolidJobs, InHire, Cbop]
BY_KEY = {c.key: c for c in ALL}
