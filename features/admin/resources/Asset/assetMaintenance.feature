@resources @asset @maintenance
Feature: Asset maintenance hold

  Scenario: Hold an asset, block a project request, then restore and delete it
    Given I am logged in
    When I create an owned individual asset quickly
    And I mark the created asset as under maintenance
    Then the created asset should show status "Under Maintenance"
    And delete should be disabled for the asset under maintenance
    When I navigate to the project Client Assets module
    And I click Request Asset
    And I select the created asset and click Select Asset
    And I enter requested quantity and approximate return time for the asset request
    And I submit the asset request
    Then I should see the asset is blocked because it is under maintenance
    When I navigate to the Resources Manage Asset page
    And I mark the created asset as available
    Then the created asset should show status "Available"
    And delete should be enabled for the created asset
    When I delete the created asset from the row menu
    Then I should see the asset deleted successfully
