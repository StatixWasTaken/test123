
function addMutualCard(mutual) {
    var mutualsTabs = document.getElementsByClassName('mutuals-tab-content')
    if (mutualsTabs.length == 0) {
        return
    }
    var cards = mutualsTabs[0].getElementsByClassName('hlist avatar-cards')
    if (cards.length == 0) {
        return
    }
    var isUserCard = isMutualUserCard(mutual)
    var safeLink = safeMutualLinkHref(mutual != null ? mutual.link : "")
    var safeIcon = safeMutualImageSrc(mutual != null ? mutual.icon : "")
    var unknownUserText = "Unknown User"
    var offlineText = "Offline"
    var displayName = sanitizeMutualText(mutual != null ? mutual.name : "", unknownUserText)
    var additionalLabel = sanitizeMutualText(mutual != null ? mutual.additional : "", "")
    var statusLabel = sanitizeMutualText(mutual != null ? (mutual.status || mutual.additional) : "", offlineText)
    var userNameText = sanitizeMutualText(mutual != null ? mutual.username : "", displayName)
    if (!userNameText.startsWith("@")) {
        userNameText = `@${userNameText}`
    }

    var li = document.createElement("li")
    li.setAttribute("class", "list-item avatar-card")
    if (isUserCard) {
        var userId = getMutualUserId(mutual)
        if (userId != null) {
            li.id = String(userId)
        }
    }

    var cardContainer = document.createElement("div")
    cardContainer.setAttribute("class", "avatar-card-container")
    var cardContent = document.createElement("div")
    cardContent.setAttribute("class", "avatar-card-content")
    var avatar = document.createElement("div")
    avatar.setAttribute("class", "avatar avatar-card-fullbody")
    var avatarLink = document.createElement("a")
    avatarLink.setAttribute("href", safeLink)
    avatarLink.setAttribute("class", "avatar-card-link")
    var imageContainer = document.createElement("span")
    imageContainer.setAttribute("class", "thumbnail-2d-container avatar-card-image")
    var image = document.createElement("img")
    image.setAttribute("class", "")
    image.setAttribute("src", safeIcon)
    image.setAttribute("alt", "")
    image.setAttribute("title", "")
    imageContainer.appendChild(image)
    avatarLink.appendChild(imageContainer)
    avatar.appendChild(avatarLink)
    var avatarStatus = document.createElement("div")
    avatarStatus.setAttribute("class", "avatar-status")
    if (isUserCard && isMutualUserOnline(mutual, statusLabel)) {
        avatarStatus.appendChild(buildMutualPresenceIcon(statusLabel))
    }
    avatar.appendChild(avatarStatus)
    cardContent.appendChild(avatar)

    var caption = document.createElement("div")
    caption.setAttribute("class", "avatar-card-caption")
    if (isUserCard) {
        var wrapper = document.createElement("span")
        var nameContainer = document.createElement("div")
        nameContainer.setAttribute("class", "avatar-name-container")
        var nameLink = document.createElement("a")
        nameLink.setAttribute("href", safeLink)
        nameLink.setAttribute("class", "text-overflow avatar-name")
        nameLink.textContent = displayName
        nameContainer.appendChild(nameLink)
        wrapper.appendChild(nameContainer)

        var usernameLabel = document.createElement("div")
        usernameLabel.setAttribute("class", "avatar-card-label")
        usernameLabel.textContent = userNameText
        wrapper.appendChild(usernameLabel)

        var stateLabel = document.createElement("div")
        stateLabel.setAttribute("class", "avatar-card-label")
        stateLabel.textContent = statusLabel
        wrapper.appendChild(stateLabel)
        caption.appendChild(wrapper)
    } else {
        var genericNameLink = document.createElement("a")
        genericNameLink.setAttribute("href", safeLink)
        genericNameLink.setAttribute("class", "text-overflow avatar-name")
        genericNameLink.textContent = displayName
        caption.appendChild(genericNameLink)
        if (additionalLabel.length > 0) {
            var genericLabel = document.createElement("div")
            genericLabel.setAttribute("class", "avatar-card-label")
            genericLabel.textContent = additionalLabel
            caption.appendChild(genericLabel)
        }
    }

    cardContent.appendChild(caption)
    cardContainer.appendChild(cardContent)
    li.appendChild(cardContainer)
    cards[0].appendChild(li)
}
