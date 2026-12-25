
 var merchCount = 0
 var merchStep = 3
 var merchPage = 0

 async function addMerch(id, name, price) {
	merchCount++
	merchContainer = document.getElementById('merchContainer')
	var merchId = parseInt(id)
	var merchName = stripTags(name)
	merchHTML = `<div style="float:left;margin-left:1px;margin-right:1px;"><div style="width:76px;" class="item-card-container remove-panel"><div class="item-card-link">
	<a class="item-card-thumb-container">
	<thumbnail-2d type="Asset" style="overflow:visible;height:76px;width:76px;position:relative;" class="item-card-thumb-container item-card-thumb ng-isolate-scope">
	<span class="thumbnail-2d-container">
	<img class="item-card-image" style="height:76px;width:76px;position:absolute;margin-left:5px;margin-top:5px;"></span>
	<img style="pointer-events:none;transform:scale(0.4);overflow:visible;width:164px;height:126px;position:absolute;right:-50px;top:-35px;" class="checkmark-image">
	</thumbnail-2d> </a> </div> <div style="width:76px;" class="item-card-caption"> <div class="item-card-equipped ng-hide"> <div class="item-card-equipped-label"></div>
	<span class="icon-check-selection"></span> </div>
	<a target="_blank" class="item-card-name-link">
	<div style="float:left;margin-top:5px;font-size:13px;width:85px;" class="text-overflow item-card-name ng-binding"></div>
	<div class="action-button"><button type="button" class="btn-fixed-width btn-growth-sm " style="width:80px;height:30px;margin-top:0px;"><div class="text-overflow item-card-price font-header-2 text-subheader margin-top-none" style="float:left;margin-top:-3px;margin-left:7px;">
	</div></button></div>
	</a></div></div></div>`
	li = document.createElement('li')
	li.setAttribute('style', 'height: 170px; width: 76px; margin-left: 10px; margin-right: 5px; display: inline-block;')
	li.classList.add("ropro-merch")
	if (merchCount > merchStep) {
		li.style.display = "none"
	}
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; the id, the name, the price, and the URLs are set below as text and attributes
	li.innerHTML = merchHTML
	var merchThumb = li.getElementsByClassName('item-card-thumb')[0]
	merchThumb.setAttribute('id', String(merchId))
	merchThumb.classList.add(String(merchId))
	li.getElementsByClassName('item-card-image')[0].setAttribute('src', chrome.runtime.getURL('/images/empty.png'))
	li.getElementsByClassName('checkmark-image')[0].setAttribute('src', chrome.runtime.getURL('/images/checkmark_start.png'))
	li.getElementsByClassName('item-card-name-link')[0].setAttribute('href', 'https://www.roblox.com/catalog/' + merchId + '/item')
	var merchNameNode = li.getElementsByClassName('item-card-name')[0]
	merchNameNode.setAttribute('title', merchName)
	merchNameNode.textContent = merchName
	appendCatalogPriceContent(li.getElementsByClassName('item-card-price')[0], price, true)
	li.getElementsByClassName('item-card-thumb')[0].addEventListener('click', async function() {
		if ($(this).find('.checkmark-image').attr('class').includes('active')) {
			$(this).find('.checkmark-image').attr('src', chrome.runtime.getURL('/images/checkmark_end.png'))
			$(this).find('.checkmark-image').removeClass('active')
			removeItem(parseInt($(this).attr('id')))
		} else {
			$(this).find('.checkmark-image').addClass('active')
			$(this).find('.checkmark-image').attr('src',chrome.runtime.getURL('/images/checkmark.png'))
			function changeImage(checkmark) {
				setTimeout(function(){
					$(checkmark).find('.checkmark-image').attr('src',chrome.runtime.getURL('/images/checkmark_done.gif'))
				}, 400)
			}
			changeImage(this)
			addItem(parseInt($(this).attr('id')))
		}
	})
	merchContainer.appendChild(li)
 }
