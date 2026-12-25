
var wearing = []
var wearingCostDict = {}
var wearingInfoDict = {}
var assetTypeDict = {}
var sandboxBundlePartIds = {}
var userID = 1
var playerType = "R15"

var sorts = {
	"Accessories":{"All Accessories":"?category=Accessories&limit=30&sortType=1&sortAggregation=1&subcategory=Accessories", "Gear": "?category=Accessories&limit=30&subcategory=Gear", "Hats": "?category=Accessories&limit=30&subcategory=HeadAccessories", "Face":"?category=Accessories&limit=30&subcategory=FaceAccessories", "Neck":"?category=Accessories&limit=30&subcategory=NeckAccessories", "Shoulder":"?category=Accessories&limit=30&subcategory=ShoulderAccessories", "Front":"?category=Accessories&limit=30&subcategory=FrontAccessories", "Back":"?category=Accessories&limit=30&subcategory=BackAccessories", "Waist":"?category=Accessories&limit=30&subcategory=WaistAccessories"},
	"Limiteds":{
		"All Limiteds":"?category=Accessories&limit=30&salesTypeFilter=2&sortAggregation=1&sortType=1&subcategory=Accessories",
		"Classic Limiteds":"?category=Accessories&limit=30&salesTypeFilter=2&sortAggregation=1&sortType=1&subcategory=Accessories&creatorName=Roblox",
		"UGC Limiteds":"?category=Accessories&limit=30&salesTypeFilter=2&sortAggregation=1&sortType=1&subcategory=Accessories"
	},
	"Faces":{"Faces": "?category=Accessories&limit=30&subcategory=FaceAccessories"},
	"Layered":{"T-Shirts":"?category=Clothing&limit=30&subcategory=TShirtAccessories", "Shirts":"?category=Clothing&limit=30&subcategory=ShirtAccessories", "Sweaters": "?category=Clothing&limit=30&subcategory=SweaterAccessories", "Jackets": "?category=Clothing&limit=30&subcategory=JacketAccessories", "Pants": "?category=Clothing&limit=30&subcategory=PantsAccessories", "Shorts": "?category=Clothing&limit=30&subcategory=ShortsAccessories", "Dresses/Skirts": "?category=Clothing&limit=30&subcategory=DressSkirtAccessories", "Shoes": "?category=Clothing&limit=30&subcategory=ShoesBundles"},
	"Classic":{"Shirts":"?category=Clothing&limit=30&subcategory=ClassicShirts", "Pants":"?category=Clothing&limit=30&subcategory=ClassicPants", "T-Shirts": "?category=Clothing&limit=30&subcategory=ClassicTShirts"}
	}
var cursors = {
	"Accessories":["",""],
	"Limiteds":["",""],
	"Faces":["",""],
	"Layered":["",""],
	"Classic":["",""]
	}
var currentTab = "Accessories"
var currentSort = "Most Popular"
var currentPage = null
var activeTab = null
var pageLoading = false
var tabs = {}
var background = "default"
var currentAnimation = null
var sandboxSearchDebounceMs = 260
var sandboxSearchDebounceTimers = new WeakMap()
var sandboxSearchLastSubmittedKeyword = new WeakMap()
var thumbnailConfig = {"thumbnailId": 2, "thumbnailType": "2d", "size": "420x420"}
var scales = {"bodyType": 0, "depth": 0, "head": 0, "height": 0, "proportion": 0, "width": 0}
var playerAvatarType = {}
var bodyColors = {}
var assets = []
var layeredClothingOrder = {64: 7, 65: 7, 68: 7, 67: 10, 66: 4, 69: 5, 72: 6, 70: 3, 71: 3}
var sandboxAvatarRenderPollDelayMs = 2000
var sandboxAvatarRenderPollMaxAttempts = 12
var sandboxWearingHoverHideDelayMs = 220
